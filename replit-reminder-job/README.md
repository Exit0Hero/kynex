# Switching on the reminders

The Kynex app sleeps when nobody is using it. This small helper wakes it every 5 minutes, so an 8 am reminder arrives by
about five past eight, also when nobody has Kynex open. It is a second, tiny project on Replit, next to the app.

You can do this on a phone in the browser (Chrome or Safari). A computer is easier for copying the keys.
**Never paste a key into a chat, a message or an email.**

## Part 1: in the Kynex app's project

1. Publish the newest version of the app first. If you have added the keys before, go to part 2.
2. Open **Tools**, then **Shell**. Type this and press Enter. It shows three keys, each after its name:

   `node scripts/push-keys.mjs`

3. Open **Tools**, then **Secrets**. Press **New Secret** and add these, one at a time:

   | Key | Value |
   |---|---|
   | `KYNEX_PUSH_PUBLIC_KEY` | its key from step 2 |
   | `KYNEX_PUSH_PRIVATE_KEY` | its key from step 2 |
   | `KYNEX_NOTIFY_RUN_KEY` | its key from step 2. This is the **wake-up key** |
   | `KYNEX_PUSH_CONTACT` | `mailto:` followed by a company email address, no space |
   | `KYNEX_PUSH` | `on` |

4. Publish the app again.

## Part 2: the small helper project

5. Open **replit.com/import**, choose **ZIP** and pick the file **kynex-reminder-job.zip**. If Replit's Agent offers to
   build or change something, say no: the helper is finished.
6. In this new project open **Tools**, then **Secrets**, and add two:

   | Key | Value |
   |---|---|
   | `KYNEX_APP_URL` | the app's address, starting with `https://` |
   | `KYNEX_NOTIFY_RUN_KEY` | the same wake-up key as in the app |

7. Press **Run** once. It should say **OK**. If it says **FAILED**, the same line says what to correct.
8. Press **Publish**. Under **Adjust settings**, set **Deployment type** to **Scheduled**.
9. Fill in the settings. The names on the screen can differ a little:

   | Setting | Choose |
   |---|---|
   | Schedule | Every 5 minutes. If it asks for a cron expression: `*/5 * * * *` |
   | Time zone | India (Asia/Kolkata) |
   | Job timeout | 5 minutes |
   | Build command | leave empty |
   | Run command | `node index.mjs` |
   | Machine | the smallest one |

10. Look at the price Replit shows, then press **Publish**.

## Part 3: did it work?

- In the helper project, open **Publishing** and look at the logs. Every 5 minutes there is one new line starting with
  **OK**, for example: `OK: sent 3, for later 0, not needed 1, not delivered 0, 2 s`.
- On your phone: finish one session in Kynex and say yes to the reminder. Then open **Account**, **Notifications** and
  press **Send me a test**. On an iPhone, Kynex must first be on the Home Screen; the app shows how.
- The next day, before you exercise: set your exercise time to the next full hour, close Kynex and wait. The reminder
  should come within about 5 minutes of that hour. It comes only on a day with exercises, and only until they are done.
- Replit says it sends an alert when a run fails.

| The line says | What to do |
|---|---|
| FAILED: Kynex did not accept the key | Copy the wake-up key again into both projects, then publish both |
| FAILED: Kynex could not be reached | Check `KYNEX_APP_URL`, and that the app is published |
| FAILED: ... not the newest Kynex | Publish the app again |
| OK: ... notifications are switched off | Set `KYNEX_PUSH` to `on` in the app and publish it |

## Turning it off

- **All notifications, straight away:** in the app's Secrets change `KYNEX_PUSH` to `off` and publish the app.
- **The helper and its monthly fee:** in the helper project open **Publishing** and take it off the web. Replit's pages
  do not say what this button is called for a scheduled project (it may be Unpublish or Shut down).

## What it costs

From Replit's own price pages, read on 26 December 2026. Replit first uses the monthly credits in your plan.

| | Each month |
|---|---|
| Fixed fee for a scheduled project | $2.00 |
| Running time, about 8,640 short runs | about $0.35 to $0.70, our estimate |
| Waking the app itself | about $0.25, our estimate |
| **Together** | **about $3** |

**Look at the Usage page after the first day.** Replit says the app is charged only while it answers. If it also charged
for the 15 minutes before the app goes back to sleep, waking it every 5 minutes would keep it on all day, and that could
cost about $35 a month. If the first day costs more than about 20 cents on
top of the $2 fee, turn the helper off and tell us.
