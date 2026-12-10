# Lisa's sheet: one-time setup (about 10 minutes, on a computer)

Do this signed in to the productivity Gmail account. You can use the Google Sheet you
already have: the script adds its own tabs (**Days**, **Months**, and one tab per
radiologist) and doesn't touch your other tabs.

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
- **One tab per radiologist**: every exam, with the time signed, category and points.

No patient names and no accession numbers are ever sent.

## If you change the script later

Use **Deploy → Manage deployments → edit (pencil) → Version: New version → Deploy**. This
keeps the same web address, so the phones don't need updating.

## The VRAD sheet (a second spreadsheet)

VRAD work (ER/INPT, Free Rad, Office PF, Office US/CT/MR, Mammo, Back Up) goes to its own
spreadsheet, apart from shift work. Set it up the same way as the first sheet:

1. Make a new spreadsheet at sheets.new (for example, "DIG VRAD").
2. **Extensions → Apps Script**, delete everything, and paste in all of `VradCode.gs`
   from this folder (https://github.com/janiml/DIGledger/blob/main/sheet/VradCode.gs).
   Save.
3. Add the script property `GROUP_CODE` with the **same** group code as the first sheet.
4. **Deploy → New deployment → Web app**, Execute as **Me**, access **Anyone**. Authorize.
5. Copy its Web app URL.

On each phone, open **Settings** and paste it into **VRAD sheet address**. Then, after VRAD
work, tap **VRAD → Send VRAD work → Send to the VRAD sheet** (turning an option off also
offers to send). It adds **VRAD Days** (one row per day per option), **VRAD Months**, and one
tab per radiologist.
