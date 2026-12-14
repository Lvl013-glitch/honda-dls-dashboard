# Dealer Sales & Stock · Honda Thailand

Dashboard of dealer sales (DLS), stock (STK), TH sales, quota, number plates and the 2WWW campaign, with sign-in by User ID and PIN.

- **Member**: Sort by Code · Dealer Stock Detail · Camp 2WWW
- **Admin**: the same, plus **Management**: user tracking (user, IP address, device), users and PINs, dealer and model management (hide or show), a summary of changes from each data update and each Admin change, and the data upload. Every section expands and collapses.

The page runs on GitHub Pages. Sign-in, user profiles, the log and the data live in Firebase (Authentication + Firestore). **The sales data is never stored in this repository.**

## Set up once

1. **Firebase project** (console.firebase.google.com, the free Spark plan is enough)
   - Authentication → Get started → Sign-in method → **Email/Password** → Enable.
   - Firestore Database → Create database → Production mode → `asia-southeast1`.
   - Firestore Database → **Rules** → paste all of [`firestore.rules`](firestore.rules) → Publish.
   - Project settings → General → Your apps → Web app (`</>`) → copy `firebaseConfig`.
   - Authentication → Settings → Authorized domains → add `lvl013-glitch.github.io`.
2. **Config**: put the values into [`js/firebase-config.js`](js/firebase-config.js) and commit.
3. **GitHub Pages**: Settings → Pages → Source: *Deploy from a branch* → `main` / root → Save.
4. Open `https://lvl013-glitch.github.io/honda-dls-dashboard/` → **First time here? Create the first Admin** (User ID, name, 6-digit PIN). This works once.
5. Sign in as that Admin → Management → **Data update** → upload `DLS Data V1.json`.
6. Management → **Users and PIN** → add Members and Admins.

## Each data update

Upload the new package (`DLS Data Vn.json`) at Management → Data update. The **Summary of changes** section then lists the dealers, models and months added or removed and the change in DLS, STK, THS and W/O NP since the upload before.

## Notes

- A User ID becomes the sign-in e-mail `<userid>@honda-dls.app` inside Firebase; the PIN is the password (6 digits).
- New users get a random 6-digit PIN, shown once to the Admin. A forgotten PIN: **Re-PIN** (Management → Users and PIN) gives a new random PIN and the old one stops working. Users change their own PIN with **Change PIN**.
- The IP address in User tracking is the public address the browser reports at sign-in (api64.ipify.org, with other services as fallbacks); people on one company network share an address.
- Install as an app: **Install** button (Chrome/Edge/Android install directly; iPad/iPhone: Safari → Share → Add to Home Screen).

## หลังบ้านกลาง (Data Hub) — `hub/`

อัปโหลดไฟล์ข้อมูลที่เดียว: `https://lvl013-glitch.github.io/honda-dls-dashboard/hub/` (Admin) → เก็บในถัง Firebase Storage `honda-dls.firebasestorage.app` ใต้ `hub/<slot>/` (ทุกเวอร์ชันเก็บไว้ ย้อนกลับได้)

| slot | ไฟล์ | ระบบที่ดึงไปใช้ |
|---|---|---|
| `v146` | V14_6 DLS and Stock Pivot (.xlsx) + DLS Data package (.json ทุก part) | V14.6 Dashboard (Management → Data update → 📥 ดึงจากหลังบ้านกลาง) |
| `quota` | Raw data update Quota (.xlsx) | ระบบยอดจอง `2w-wing-win/booking/` (Raw data → 📥) |
| `camp` | Campaign target / result by code · by owner (.xlsx/.csv) | ระบบแคมเปญ `2w-wing-win/admin/` (นำเข้าข้อมูลร้าน → 📥) |
| `np` | NP data (.xlsx/.csv: คอลัมน์ Block · TR · Province · Brand + คอลัมน์เดือน) | Flash Report V17 `flash/` (ดึงเองเมื่อเปิดหน้า / ปุ่ม 🔄) |

ตั้งค่าครั้งเดียว:
1. Storage → Rules → วาง [`storage.rules`](storage.rules) → Publish (กด Allow เมื่อถามสิทธิ์อ่าน Firestore)
2. Authentication → Sign-in method → **Anonymous** → Enable (ให้หน้าผู้จัดของระบบยอดจอง/แคมเปญอ่านถังได้)
3. CORS ของถัง: Google Cloud Shell → อัปโหลด [`cors.json`](cors.json) → `gsutil cors set cors.json gs://honda-dls.firebasestorage.app`
