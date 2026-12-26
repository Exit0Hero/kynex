import type { Me } from "@kynex/api-client-react";
import { useQueryClient } from "@tanstack/react-query";
import { useEffect, useState, type FormEvent } from "react";
import { Redirect, useLocation, useSearch } from "wouter";
import { BasketButton, BigTick, LinkRow, Price, ProductArt, Quantity, StepPage, Steps, Sums, TestNote, Thumb } from "../../components/shop/parts.tsx";
import { Shell } from "../../components/Shell.tsx";
import { NIco } from "../../components/next/NIco.tsx";
import { Loading } from "../../components/ui.tsx";
import { useLang } from "../../lib/lang.ts";
import { BASKET_KEY, cancelOrder, makeOrder, ORDERS_KEY, payOrder, setQuantity, ShopError, SUGGESTIONS_KEY, useBasket, useOrders, useProducts, useSuggestions, type Address, type Basket, type Order, type Pretend } from "../../lib/shop/api.ts";
import { andOthers, countOrders, FIELDS, FIX, longDate, T, type Lang } from "../../lib/shop/words.ts";
import { useTapPause } from "../../lib/use-tap-pause.ts";
import { Sheet } from "../PatientHome.tsx";

/**
 * THE SHOP (drawings approved 26 Dec 2026). It sits inside Care, below everything medical: not a tab, not on Home, never
 * a pop-up. Buying is its own journey and never touches the therapy plan. Products are marked samples and the only
 * payment is the server's test step, which takes nothing; the yellow line says so wherever it is used.
 */
const SHOP = "/care/shop";
const problem = (e: unknown, lang: Lang) => (lang === "en" ? (e as Error).message : "कुछ गड़बड़ हुई। फिर कोशिश करें।");

/** Puts a new number in the basket and keeps every page's basket in step. */
function useQuantity(lang: Lang) {
  const qc = useQueryClient();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const change = async (slug: string, n: number): Promise<boolean> => {
    setBusy(true);
    setError("");
    try {
      qc.setQueryData<Basket>(BASKET_KEY, await setQuantity(slug, n));
      return true;
    } catch (e) {
      setError(e instanceof ShopError && e.status === 404 ? T.gone[lang] : problem(e, lang));
      return false;
    } finally {
      setBusy(false);
    }
  };
  return { busy, error, change };
}

const Bad = ({ children }: { children: string }) => (children ? <p role="alert" className="mt-3 rounded-[22px] bg-bad-soft px-5 py-3 text-sm text-bad">{children}</p> : null);

export function ShopPage({ me }: { me: Me }) {
  const [lang] = useLang();
  const products = useProducts();
  const basket = useBasket().data;
  const orders = useOrders().data;
  return (
    <Shell me={me} title={T.shop[lang]} back={{ href: "/care", label: T.care[lang] }} aside={<BasketButton count={basket?.count ?? 0} lang={lang} />}>
      {products.isError ? (
        <Bad>{problem(products.error, lang)}</Bad>
      ) : !products.data ? (
        <Loading />
      ) : (
        <>
          <div className="sh-list">
            {products.data.map((p) => (
              <ProductCard key={p.slug} slug={p.slug} name={p.name[lang]} line={p.line[lang]} paise={p.pricePaise} lang={lang} />
            ))}
          </div>
          <section className="nx-g nx-list lg:max-w-[420px]">
            <LinkRow icon="box" href={`${SHOP}/orders`} title={T.myOrders[lang]} note={orders?.length ? countOrders(orders.length, lang) : T.noOrders[lang]} />
          </section>
        </>
      )}
    </Shell>
  );
}

function ProductCard({ slug, name, line, paise, lang }: { slug: string; name: string; line: string; paise: number | null; lang: Lang }) {
  const [, navigate] = useLocation();
  return (
    <button type="button" className="nx-g sh-pcard" onClick={() => navigate(`${SHOP}/p/${slug}`)}>
      <span className="sh-pic">
        <ProductArt slug={slug} />
      </span>
      <span className="sh-inf">
        <b>{name}</b>
        <span className="mb-2 mt-1 block text-[13.5px] leading-snug text-ink-soft">{line}</span>
        <Price paise={paise} lang={lang} />
      </span>
      <NIco name="chev" className="text-[#8a94a0]" />
    </button>
  );
}

/** One product. Opened from a report (`?from=`), the physio's words come with it and Back returns to the report. */
export function ProductPage({ me, slug }: { me: Me; slug: string }) {
  const [lang] = useLang();
  const [, navigate] = useLocation();
  const from = new URLSearchParams(useSearch()).get("from");
  const products = useProducts();
  const basket = useBasket().data;
  const suggestion = useSuggestions().data?.find((s) => from && s.sessionId === from && s.product.slug === slug);
  const [n, setN] = useState(1);
  const q = useQuantity(lang);
  const p = products.data?.find((x) => x.slug === slug);
  const inBasket = basket?.lines.find((l) => l.product.slug === slug)?.quantity ?? 0;
  const add = async () => {
    if (await q.change(slug, Math.min(10, inBasket + n))) navigate(`${SHOP}/basket`);
  };
  return (
    <Shell
      me={me}
      title={from ? T.backToReport[lang] : T.shop[lang]}
      back={from ? { href: `/reports/${from}`, label: T.backToReport[lang] } : { href: SHOP, label: T.shop[lang] }}
      aside={<BasketButton count={basket?.count ?? 0} lang={lang} />}
    >
      {!p ? (
        products.isPending ? <Loading /> : <Bad>{products.isError ? problem(products.error, lang) : T.gone[lang]}</Bad>
      ) : (
        <div className="nx-cols">
          <div className={`nx-g sh-big ${suggestion ? "short" : ""}`}>
            <ProductArt slug={slug} />
            {p.sample && <small>{T.samplePicture[lang]}</small>}
          </div>
          <div>
            {suggestion && <Suggested lang={lang} />}
            <h2 className="nx-h2 mt-1.5">{p.name[lang]}</h2>
            <p className="nx-sub mt-1">{p.line[lang]}</p>
            <p className="mt-3">
              <Price paise={p.pricePaise} lang={lang} />
            </p>
            {suggestion?.note && <p className="mt-3 text-[16px]">“{suggestion.note}”</p>}
            <section className="nx-g nx-list mt-3">
              <LinkRow icon="box" title={T.deliveryReturns[lang]} note={T.toConfirm[lang]} />
            </section>
            {suggestion && <p className="mt-3.5 text-[14px] text-ink-soft">{T.yourChoice[lang]}</p>}
            <div className="sh-act">
              <Quantity value={n} name={p.name[lang]} busy={q.busy} lang={lang} onChange={setN} />
              <button type="button" className="nx-pb" disabled={q.busy || !basket} onClick={() => void add()}>
                {T.add[lang]}
              </button>
            </div>
            <Bad>{q.error}</Bad>
          </div>
        </div>
      )}
    </Shell>
  );
}

export const Suggested = ({ lang }: { lang: Lang }) => (
  <p className="sh-sug" lang={lang}>
    <NIco name="user" size={16} />
    {T.suggested[lang]}
  </p>
);

export function BasketPage() {
  const [lang] = useLang();
  const [, navigate] = useLocation();
  const basket = useBasket();
  const q = useQuantity(lang);
  const b = basket.data;
  const more = (
    <button type="button" className={b?.count ? "nx-txtb" : "nx-pb"} onClick={() => navigate(SHOP)}>
      {b?.count ? T.keepLooking[lang] : T.seeShop[lang]}
    </button>
  );
  return (
    <StepPage
      title={T.basket[lang]}
      lang={lang}
      onBack={() => navigate(SHOP)}
      foot={
        b && (
          <>
            {b.count > 0 && (
              <button type="button" className="nx-pb" disabled={q.busy || !b.canOrder} onClick={() => navigate(`${SHOP}/checkout`)}>
                {T.goOn[lang]}
              </button>
            )}
            {more}
          </>
        )
      }
    >
      {!b ? (
        basket.isError ? <Bad>{problem(basket.error, lang)}</Bad> : <Loading />
      ) : b.count === 0 ? (
        <div className="py-16 text-center">
          <span className="sh-bigi">
            <NIco name="bag" size={30} />
          </span>
          <p className="nx-h2 mt-4">{T.empty[lang]}</p>
        </div>
      ) : (
        <>
          <ul className="nx-g nx-list mt-3">
            {b.lines.map(({ product: p, quantity }) => (
              <li key={p.slug} className="nx-row">
                <Thumb slug={p.slug} />
                <span className="rl">
                  {p.name[lang]}
                  <span className="mt-1.5 block">
                    <Price paise={p.pricePaise} lang={lang} />
                  </span>
                </span>
                <Quantity value={quantity} name={p.name[lang]} min={0} busy={q.busy} lang={lang} onChange={(n) => void q.change(p.slug, n)} />
              </li>
            ))}
          </ul>
          <section className="nx-g nx-card mt-3">
            <Sums
              total
              rows={[
                [T.products[lang], <Price key="p" paise={b.itemsPaise} lang={lang} />],
                [T.delivery[lang], <Price key="d" paise={b.deliveryPaise} none="notDecided" lang={lang} />],
                [T.total[lang], <Price key="t" paise={b.totalPaise} lang={lang} />],
              ]}
            />
          </section>
          {!b.canOrder && <Bad>{T.closed[lang]}</Bad>}
          <Bad>{q.error}</Bad>
        </>
      )}
    </StepPage>
  );
}

const EMPTY: Address = { name: "", mobile: "", line1: "", line2: "", city: "", state: "", pincode: "" };

/** The address, then the order to check, then the test payment. Touch only. */
export function CheckoutPage({ me }: { me: Me }) {
  const [lang] = useLang();
  const [, navigate] = useLocation();
  const qc = useQueryClient();
  const basket = useBasket();
  const [address, setAddress] = useState<Address | null>(null);
  const [order, setOrder] = useState<Order | null>(null);
  const [busy, setBusy] = useState(false);
  const [bad, setBad] = useState<keyof Address | null>(null);
  const [error, setError] = useState("");
  const [refused, setRefused] = useState(false);
  useTapPause(order ? "check" : "address");
  const b = basket.data;
  // The last address is filled in, so nobody types it twice. The first time, what the profile already knows.
  useEffect(() => {
    if (b && !address) setAddress(b.lastAddress ?? { ...EMPTY, name: me.displayName, mobile: (me.mobile ?? "").replace(/^\+91\s*/, ""), city: me.city ?? "" });
  }, [b, address, me]);

  if (basket.isError) return <StepPage lang={lang} touch onBack={() => navigate(`${SHOP}/basket`)}><Bad>{problem(basket.error, lang)}</Bad></StepPage>;
  if (!b || !address) return <StepPage lang={lang} touch onBack={() => navigate(`${SHOP}/basket`)}><Loading /></StepPage>;
  if (!order && b.count === 0) return <Redirect to={`${SHOP}/basket`} replace />;

  const next = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setBad(null);
    setError("");
    try {
      setOrder(await makeOrder(address));
    } catch (err) {
      const field = err instanceof ShopError ? err.field : undefined;
      if (field) {
        setBad(field);
        document.getElementById(`sh-${field}`)?.focus();
      } else setError(problem(err, lang));
    } finally {
      setBusy(false);
    }
  };
  const pay = async (pretend: Pretend) => {
    if (!order) return;
    setBusy(true);
    setError("");
    setRefused(false);
    try {
      const done = await payOrder(order.id, pretend);
      qc.setQueryData<Order[]>(ORDERS_KEY, (list) => [done, ...(list ?? []).filter((o) => o.id !== done.id)]);
      void qc.invalidateQueries({ queryKey: ["shop"] });
      navigate(`${SHOP}/placed/${done.id}`, { replace: true });
    } catch (err) {
      if (err instanceof ShopError && err.status === 402) setRefused(true);
      else setError(problem(err, lang));
      setBusy(false);
    }
  };

  if (!order) {
    return (
      <form onSubmit={(e) => void next(e)} noValidate>
        <StepPage
          title={T.where[lang]}
          lang={lang}
          touch
          onBack={() => navigate(`${SHOP}/basket`)}
          foot={
            <button type="submit" className="nx-pb" disabled={busy}>
              {T.goOn[lang]}
            </button>
          }
        >
          <Steps at={0} lang={lang} />
          <div className="sh-fds">
            {FIELDS.map((f) => (
              <FieldRow key={f.key} f={f} value={address[f.key]} bad={bad === f.key} lang={lang} onChange={(v) => (setAddress({ ...address, [f.key]: v }), bad === f.key && setBad(null))} />
            ))}
          </div>
          <Bad>{error}</Bad>
        </StepPage>
      </form>
    );
  }

  return (
    <StepPage
      title={T.check[lang]}
      lang={lang}
      touch
      onBack={() => setOrder(null)}
      foot={
        <>
          <button type="button" className="nx-pb" disabled={busy} onClick={() => void pay("paid")}>
            {T.placeTest[lang]}
          </button>
          {order.test && (
            <button type="button" className="nx-txtb" disabled={busy} onClick={() => void pay("refused")}>
              {T.tryRefused[lang]}
            </button>
          )}
        </>
      }
    >
      <Steps at={1} lang={lang} />
      <OrderLines order={order} lang={lang} prices />
      <section className="nx-g nx-list mt-3">
        <div className="nx-row">
          <span className="chip">
            <NIco name="home" />
          </span>
          <span className="rl">
            {order.address.name}
            <small>{[order.address.line1, order.address.line2, `${order.address.city} ${order.address.pincode}`, order.address.state].filter(Boolean).join(", ")}</small>
          </span>
          <button type="button" className="sh-lk" onClick={() => setOrder(null)}>
            {T.change[lang]}
          </button>
        </div>
      </section>
      <section className="nx-g nx-card mt-3">
        <Sums
          total
          rows={[
            [T.delivery[lang], <Price key="d" paise={b.deliveryPaise} none="notDecided" lang={lang} />],
            [T.total[lang], <Price key="t" paise={order.totalPaise} lang={lang} />],
          ]}
        />
      </section>
      <TestNote notice={order.notice} lang={lang} />
      <Bad>{error}</Bad>
      {refused && (
        <PaymentRefused
          lang={lang}
          kept={T.basketKept[lang]}
          backText={T.backToBasket[lang]}
          onAgain={() => setRefused(false)}
          onBack={() => navigate(`${SHOP}/basket`)}
        />
      )}
    </StepPage>
  );
}

function FieldRow({ f, value, bad, lang, onChange }: { f: (typeof FIELDS)[number]; value: string; bad: boolean; lang: Lang; onChange: (v: string) => void }) {
  return (
    <>
      <label className={`sh-fd ${f.half ? "half" : ""} ${bad ? "bad" : ""}`}>
        <span>{f.label[lang]}</span>
        <input
          id={`sh-${f.key}`}
          value={value}
          type={f.mode === "tel" ? "tel" : "text"}
          inputMode={f.mode}
          autoComplete={f.auto}
          maxLength={f.max}
          aria-invalid={bad || undefined}
          aria-describedby={bad ? `sh-${f.key}-fix` : undefined}
          onChange={(e) => onChange(e.target.value)}
        />
      </label>
      {bad && (
        <p id={`sh-${f.key}-fix`} role="alert" className="sh-fdx">
          {FIX[f.key][lang]}
        </p>
      )}
    </>
  );
}

/** Said plainly, with nothing lost. Used by the shop and by the plan. */
export function PaymentRefused({ lang, kept, backText, onAgain, onBack }: { lang: Lang; kept: string; backText: string; onAgain: () => void; onBack: () => void }) {
  return (
    <Sheet onClose={onAgain} label={T.refused[lang]}>
      <span className="sh-bigi">
        <NIco name="alert" size={30} />
      </span>
      <h3 className="mt-4 text-center">{T.refused[lang]}</h3>
      <p className="nx-sub mt-1.5 text-center">{kept}</p>
      <button type="button" className="nx-pb mt-5" onClick={onAgain}>
        {T.tryAgain[lang]}
      </button>
      <button type="button" className="nx-txtb" onClick={onBack}>
        {backText}
      </button>
    </Sheet>
  );
}

function OrderLines({ order, lang, prices }: { order: Order; lang: Lang; prices?: boolean }) {
  return (
    <ul className="nx-g nx-list mt-3">
      {order.items.map((i) => (
        <li key={i.slug} className="nx-row">
          <Thumb slug={i.slug} />
          <span className="rl">
            {i.name[lang]}
            <small>
              {T.quantity[lang]} {i.quantity}
            </small>
          </span>
          {prices && <Price paise={i.pricePaise} lang={lang} />}
        </li>
      ))}
    </ul>
  );
}

/** The order asked for in the address bar, from "My orders". */
function useOrder(id: string) {
  const orders = useOrders();
  return { order: orders.data?.find((o) => o.id === id), waiting: orders.isPending };
}

export function PlacedPage({ id }: { id: string }) {
  const [lang] = useLang();
  const [, navigate] = useLocation();
  const { order, waiting } = useOrder(id);
  useTapPause("placed");
  if (!order) return waiting ? <StepPage lang={lang}><Loading /></StepPage> : <Redirect to={`${SHOP}/orders`} replace />;
  return (
    <StepPage
      lang={lang}
      foot={
        <>
          <button type="button" className="nx-pb" onClick={() => navigate("/")}>
            {T.backToPlan[lang]}
          </button>
          <button type="button" className="nx-txtb" onClick={() => navigate(`${SHOP}/orders`)}>
            {T.seeOrders[lang]}
          </button>
        </>
      }
    >
      <BigTick title={T.placed[lang]} note={order.number} />
      <TestNote notice={order.notice} lang={lang} />
      <OrderLines order={order} lang={lang} />
    </StepPage>
  );
}

function Track({ order, lang }: { order: Order; lang: Lang }) {
  if (order.status === "cancelled") {
    return (
      <p className="mt-2 flex items-center gap-1.5 text-[14px] text-ink-soft">
        <NIco name="close" size={16} />
        {T.cancelled[lang]}
      </p>
    );
  }
  const n = order.status === "delivered" ? 3 : order.status === "sent" ? 2 : 1;
  return (
    <ol className="sh-trk">
      {T.track[lang].map((s, i) => (
        <li key={s} className={i < n ? "d" : ""} aria-current={i === n - 1 ? "step" : undefined}>
          <i>{i < n && <NIco name="check" size={14} />}</i>
          {s}
        </li>
      ))}
    </ol>
  );
}

function CancelOrder({ order, lang, onClose }: { order: Order; lang: Lang; onClose: () => void }) {
  const qc = useQueryClient();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const yes = async () => {
    setBusy(true);
    try {
      const gone = await cancelOrder(order.id);
      qc.setQueryData<Order[]>(ORDERS_KEY, (list) => list?.map((o) => (o.id === gone.id ? gone : o)));
      void qc.invalidateQueries({ queryKey: SUGGESTIONS_KEY });
      onClose();
    } catch (e) {
      setError(problem(e, lang));
      setBusy(false);
    }
  };
  return (
    <Sheet onClose={onClose} label={T.cancelOrderQ[lang]}>
      <h3 className="text-center">{T.cancelOrderQ[lang]}</h3>
      <p className="nx-sub mt-1.5 text-center">{T.cancelOrderNote[lang]}</p>
      <Bad>{error}</Bad>
      <button type="button" className="nx-pb mt-5" disabled={busy} data-needs-yes onClick={() => void yes()}>
        {T.yesCancel[lang]}
      </button>
      <button type="button" className="nx-sb mt-2.5" onClick={onClose}>
        {T.keepOrder[lang]}
      </button>
    </Sheet>
  );
}

export function OrdersPage({ me }: { me: Me }) {
  const [lang] = useLang();
  const orders = useOrders();
  const [, navigate] = useLocation();
  const [cancel, setCancel] = useState<Order | null>(null);
  return (
    <Shell me={me} title={T.myOrders[lang]} back={{ href: SHOP, label: T.shop[lang] }}>
      {!orders.data ? (
        orders.isError ? <Bad>{problem(orders.error, lang)}</Bad> : <Loading />
      ) : orders.data.length === 0 ? (
        <section className="nx-g nx-card text-center">
          <p className="nx-sub">{T.noOrders[lang]}</p>
          <button type="button" className="nx-pb mt-4" onClick={() => navigate(SHOP)}>
            {T.seeShop[lang]}
          </button>
        </section>
      ) : (
        <div className="grid items-start gap-3 md:grid-cols-2 lg:gap-[18px]">
          {orders.data.map((o) => (
            <section key={o.id} className="nx-g nx-card" aria-label={o.number}>
              <OrderHead order={o} lang={lang} />
              <div className="flex items-center gap-3 py-3">
                <Thumb slug={o.items[0]!.slug} />
                <p className="min-w-0 flex-1 leading-snug">
                  {o.items[0]!.name[lang]}
                  <span className="block text-[13px] text-ink-soft">{o.items.length > 1 ? andOthers(o.items.length - 1, lang) : `${T.quantity[lang]} ${o.items[0]!.quantity}`}</span>
                </p>
              </div>
              <Track order={o} lang={lang} />
              <div className={o.status === "placed" ? "nx-two" : "mt-3.5"}>
                <button type="button" className="nx-sb" onClick={() => navigate(`${SHOP}/orders/${o.id}`)}>
                  {T.seeOrder[lang]}
                </button>
                {o.status === "placed" && (
                  <button type="button" className="nx-sb grey" onClick={() => setCancel(o)}>
                    {T.cancelOrder[lang]}
                  </button>
                )}
              </div>
            </section>
          ))}
        </div>
      )}
      {cancel && <CancelOrder order={cancel} lang={lang} onClose={() => setCancel(null)} />}
    </Shell>
  );
}

const OrderHead = ({ order, lang }: { order: Order; lang: Lang }) => (
  <p className="flex items-center justify-between gap-3">
    <b className="font-semibold">{order.number}</b>
    <span className="text-[14px] text-ink-soft">{order.placedAt && longDate(order.placedAt, lang, false)}</span>
  </p>
);

/** "See order": everything in it, where it goes, and how far it is. */
export function OrderPage({ me, id }: { me: Me; id: string }) {
  const [lang] = useLang();
  const { order, waiting } = useOrder(id);
  const [cancel, setCancel] = useState(false);
  if (!order && !waiting) return <Redirect to={`${SHOP}/orders`} replace />;
  return (
    <Shell me={me} title={T.order[lang]} back={{ href: `${SHOP}/orders`, label: T.myOrders[lang] }}>
      {!order ? (
        <Loading />
      ) : (
        <div className="nx-cols">
          <div>
            <section className="nx-g nx-card">
              <OrderHead order={order} lang={lang} />
              <Track order={order} lang={lang} />
            </section>
            <OrderLines order={order} lang={lang} prices />
          </div>
          <div>
            <section className="nx-g nx-list">
              {/* The street stays off this page: Kynex may read it aloud, and an address is not for that. */}
              <LinkRow icon="home" title={T.goesTo[lang]} note={`${order.address.name}, ${order.address.city}`} />
            </section>
            <section className="nx-g nx-card mt-3">
              <Sums total rows={[[T.total[lang], <Price key="t" paise={order.totalPaise} lang={lang} />]]} />
            </section>
            <TestNote notice={order.notice} lang={lang} />
            {order.status === "placed" && (
              <button type="button" className="nx-sb grey mt-3" onClick={() => setCancel(true)}>
                {T.cancelOrder[lang]}
              </button>
            )}
          </div>
        </div>
      )}
      {order && cancel && <CancelOrder order={order} lang={lang} onClose={() => setCancel(false)} />}
    </Shell>
  );
}
