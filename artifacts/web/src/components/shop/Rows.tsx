import { useOrders, usePlan, useProducts } from "../../lib/shop/api.ts";
import { countOrders, T, type Lang } from "../../lib/shop/words.ts";
import { LinkRow } from "./parts.tsx";

/** The shop's one way in: last on Care, below everything medical. Hidden while there is nothing to sell. */
export function CareShop({ lang }: { lang: Lang }) {
  const products = useProducts().data;
  if (!products?.length) return null;
  return (
    <>
      <p className="nx-lbl">{T.forHome[lang]}</p>
      <section className="card nx-list">
        <LinkRow icon="bag" href="/care/shop" title={T.shop[lang]} note={T.shopNote[lang]} />
      </section>
    </>
  );
}

/** Account: "My plan" for people looked after through the app only, and "My orders" once there is one. */
export function AccountShopRows({ lang }: { lang: Lang }) {
  const plan = usePlan().data;
  const orders = useOrders().data;
  const sub = plan?.subscription;
  return (
    <>
      {plan && (sub || plan.canBuy) && <LinkRow icon="shield" href="/account/plan" title={T.myPlan[lang]} note={sub ? `${T.atHome[lang]} · ${(sub.state === "active" ? T.active : sub.state === "cancelled" ? T.cancelled : T.ended)[lang]}` : T.noPlan[lang]} />}
      {!!orders?.length && <LinkRow icon="box" href="/care/shop/orders" title={T.myOrders[lang]} note={countOrders(orders.length, lang)} />}
    </>
  );
}
