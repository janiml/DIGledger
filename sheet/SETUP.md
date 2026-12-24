# Lisa's sheet: one-time setup (about 10 minutes, on a computer)

Do this signed in to the productivity Gmail account. You can use the Google Sheet you
already have: the script adds its own tabs (**Days**, **Months**, **Exams** and the pay tabs) and doesn't
touch your other tabs.

1. **Open the sheet.** Open your existing sheet, or make a new one at sheets.new.
2. **Add the script.** Click **Extensions → Apps Script**. Delete everything in the
   editor, then paste in all of `Code.gs` from this folder: open
   https://github.com/janiml/DIGledger/blob/main/sheet/Code.gs, click the **Copy raw file**
   button, and paste. Click the **Save** (disk) icon.
3. **Choose a group code.** In Apps Script, click the **gear (Project Settings)** on the
   left. At the bottom, click **Add script property**. Enter:
   - Property: `GROUP_CODE`
   - Value: a code only your group knows, for example a word and a number. Don't use
     anything personal.

   Click **Save script properties**. Don't put this code anywhere public, including the
   app's GitHub repo.
4. **Turn it on.** Click **Deploy → New deployment**. Click the gear next to
   "Select type" and choose **Web app**. Set:
   - Execute as: **Me**
   - Who has access: **Anyone**

   Click **Deploy**. Google asks you to authorize. Choose the account, then
   **Advanced → Go to (project name) (unsafe)** (this shows because you wrote the script
   yourself), then **Allow**.
5. **Copy the Web app URL.** It starts with `https://script.google.com/macros/s/` and ends
   with `/exec`. This address isn't secret: the group code is what keeps others out.

## Each phone

In the app, open **Settings** and fill in:
- **Lisa's sheet address**: the Web app URL from step 5.
- **Sheet group code**: the code from step 3.

Then, on any day, tap **Send file to Lisa → Send to Lisa's sheet**. Sending the same day
again replaces that day in the sheet, so a re-send never double counts.

## What lands in the sheet

- **Days**: one row per radiologist per day, with shift, target, exams, points, points
  at $5 and $10, points over the cap, bonus $, late reads, hardware, and when it was sent.
- **Months**: totals per radiologist per month. It updates itself.
- **Exams**: every exam from everyone, one row each, with the date, radiologist, time signed,
  category and points. To see one person, use **Data → Create filter view** and filter the
  Radiologist column (a filter view is yours alone and doesn't change what others see).
  Older versions kept one tab per radiologist; the first send after updating moves those rows
  here and removes the old tabs.
- **Locked months**: **DIG Ledger → Lock this month (paid)** also hides that month's Points, VRAD
  and Helper Shift tabs, leaving its Pay Summary in view. **View → Hidden sheets** shows them.

No patient names and no accession numbers are ever sent.

## If you change the script later

Use **Deploy → Manage deployments → edit (pencil) → Version: New version → Deploy**. This
keeps the same web address, so the phones don't need updating.

## VRAD work

VRAD work (ER/INPT, Free Rad, Office PF, Office US/CT/MR, Mammo, Back Up) goes to this same
sheet, in its own tabs: **VRAD Days** (one row per day per option), **VRAD Months**, and
**VRAD Exams** (one row per exam, with the radiologist). Nothing extra to set up: when `Code.gs` is updated, paste
the new version over the old one, then **Deploy → Manage deployments → (pencil) Edit →
Version: New version → Deploy**. The Web app URL stays the same and GROUP_CODE stays as it is.

On a phone, after VRAD work, tap **VRAD → Send VRAD work → Send to the VRAD sheet**.

## Pay tabs

For each pay period (the 21st to the 20th, named for the month it ends in), the script makes
four tabs, newest period first, in one tab color per period:
- **Pay Summary <Month Year>**: that period's rates at the top, then one row per radiologist:
  shift points and pay, VRAD pay by column, helper points, shifts and pay, **On-site**, **Drive**,
  **Shift diff**, and **Total owed**. On-site ($200: DIC Mammo, LC Hosp, LC Mammo, NFR IR, NFR Mammo,
  NFR Hosp, VIP, INV), Drive ($75 to Lake City; Ruoss to NFR Mammo $200) and Shift diff (Mon–Fri 3-11
  $400, Mon–Fri 5-1 $600, Sat/Sun/holiday 4-1 $600) come from the app with each day sent, from that
  group schedule. They're paid to everyone on the schedule for each day of the period up to today,
  whether or not they've sent anything, so Pay Summary lists everyone owed them. The script reads
  the schedule published with the app into a **Schedule** tab (every few hours on a send, and every
  time you run **DIG Ledger → Build pay tabs**). When the schedule changes (a swap), the app's
  schedule file is updated and the next refresh picks it up. The first time the script reads the
  schedule, Google asks you to allow it to "connect to an external service": allow it.
- **Points <Month Year>**: points over target (already capped) per radiologist per day, daily
  points and money, monthly totals and pay.
- **VRAD <Month Year>**: VRAD pay in dollars under DIG (office US/CT/MR), DIG XR (office
  X-rays), IP/ER, Backup, MG and Free, with totals and a grand total per radiologist.
- **Helper Shift <Month Year>**: helper points per weekend day (holidays are added when
  helper points come in), point pay, shifts worked, base pay and total pay.

**Pay Rates** holds the rates for new periods. Each period copies them when it begins and keeps
its own copy at the top of its Pay Summary tab. Changing Pay Rates never changes a period that
has already begun; change the rates on a period's Pay Summary tab to change that period only.

The cells are formulas over **Days** and **VRAD Days**, so a day sent again updates them.
Notes typed into the pay tabs are kept. A new radiologist gets a column the first time they
send a day.

The **DIG Ledger** menu (reload the sheet after updating the script):
- **Build pay tabs**: run once to make the tabs for days sent before this version.
- **Lock this month (paid)**: from any of a month's pay tabs, turns its four tabs into fixed
  numbers once it's paid. Days sent later still go to Days and VRAD Days, but a locked month
  doesn't change.
- **Tidy tab order**: puts the tabs back in order if they get moved around.

## Helper shift sign-ups (SignUpGenius)

The helper shift's base pay ($700, set on each period's Pay Summary) goes only to the person
signed up on SignUpGenius for that evening. Points signed 6–9 PM still pay $7 each to whoever read them.

1. On the **Helpers** tab, put `SignUpGenius link` in **A1** and the sign-up's public link
   (`https://www.signupgenius.com/go/...`) in **B1**. When a new sign-up is made for the next
   block of weekends, paste its link over the old one: dates already read are kept.
2. Run **DIG Ledger → Build pay tabs**. The script reads who signed up for each evening into the
   Helpers tab (date and last name only, never emails) and the Helper Shift tab counts each
   person's signed-up evenings, up to today, as shifts worked. It reads the sign-up again every
   few hours when someone sends, so late sign-ups are picked up.
3. The last name on SignUpGenius has to match the name on the schedule (e.g. "Kim").

If there's an older Helpers tab with a pasted export, clear it first: the script writes the list itself.


## Shift trades

When two radiologists trade a day, either one records it in the app: tap the shift box (or
"Traded shifts this day?") and pick who they traded with. A trade swaps the two people's whole day,
so nobody ends up on the same shift.

- The trade goes to the **Swaps** tab (date, both names, both original shifts, when it was entered).
  The Schedule tab, and so on-site, drive and shift diff pay, moves both people right away, and the
  other person's app shows the trade the next time it's opened.
- Either person can undo it from the app; the row stays on the Swaps tab marked **Undone**.
- Lightning Bolt decides in the end: a trade holds for **5 days after the shift**, and only while the
  schedule export still shows both days as they were. Once a new export has the trade (or shows
  something else), the export is used.
- To cancel a trade by hand, type `Undone` in its Status cell, then run DIG Ledger → Build pay tabs.

## Pace review (flag only)

The **Pace review** tab lists shifts where work may have been held back for VRAD. Nothing on it
changes pay. A day is listed when all three are true:

1. The radiologist's **usual pace** that day was at least 10 points an hour. That's the shift
   minus its first and last hour, with breaks longer than 45 minutes left out.
2. The **last hour** of the shift was under half of that pace.
3. Within **90 minutes after the shift**, they read at least 20 VRAD points (ER/INPT, Back Up or
   Free Rad) at least 25% faster than their usual pace.

"Short by" is how many points the last hour fell below their usual pace. Shift hours come from the
Schedule tab, trades included. A day is checked each time it's sent, and the last 45 days are
re-checked on DIG Ledger → Build pay tabs.

Type in the **Note** column (e.g. "procedure at 8 pm", "discussed"). A row with a note stays even if
the day stops being flagged; it then shows "No longer flagged". The thresholds are at the top of
the pace review section in Code.gs (`PACE`).

A flag is a reason to look, not proof. The app sees only the exams each person signed, not what
was waiting on the worklist, so a slow last hour can have a good reason.

## Reading order (weekends and holidays, flag only)

On Saturdays, Sundays and holidays everyone reads the ER and inpatient list, and stats should be read
oldest first. The app reads each exam's done time and priority (Stat, Normal, Routine) from the
photos, and the Exams tab keeps them (Done and Priority columns). The **Reading order** tab then
shows, per radiologist per weekend or holiday day:

- **Stat reads**, and **In order %**: the share of their stats signed while at most one older stat
  was still waiting.
- **Older stats left waiting (avg)**: for each stat they signed, how many older stats were still on
  the list then (signed later by anyone). Reading oldest first keeps this near 0.
- **Newer than oldest waiting (avg min)**: how much newer their stats were than the oldest one left.
- **Stat wait (median min)**: done to signed.
- **Flag** "Reads newer stats first": at least 10 stats, an average of 2+ older stats left waiting,
  and an in-order % at least 20 points below everyone else reading that day.

Only stats count: routine inpatient times aren't reliable, since the clock can start hours before
the scan. It's only as complete as the group's sends: exams read by someone who doesn't send aren't seen.
Days are checked when sent and re-checked on Build pay tabs (last 45 days). Notes typed in the Note
column are kept. The thresholds are `ORDER` in Code.gs. Nothing here changes pay.
