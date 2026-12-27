# Security Specification — NusaNet Billing ISP

## Data Invariants
1. Hanya pengguna terautentikasi dengan `email_verified == true` yang dapat mengakses data operasional.
2. Super Admin (`umartriwangga@gmail.com` terverifikasi atau dokumen `/users/{uid}` aktif dengan `roleId == 'super-admin'`) memiliki akses lintas seluruh cabang.
3. Operator cabang non-super-admin hanya dapat membaca/memodifikasi dokumen pada `branchId` yang terdaftar dalam `users/{uid}.branchIds`.
4. Profil pengguna (`/users/{uid}`) memuat PII (email) sehingga hanya dapat dibaca oleh pemilik dokumen (`request.auth.uid == userId`) atau Super Admin.
5. Pengguna biasa tidak pernah dapat mengubah `roleId`, `branchIds`, atau `status` akunnya sendiri.
6. Semua field `createdAt` dan `updatedAt` harus menggunakan server timestamp (`request.time`), dan `createdAt` / `createdBy` tidak dapat dimodifikasi setelah dibuat.
7. Semua kredensial perangkat router MikroTik, OLT, atau WhatsApp Gateway tidak disimpan sebagai plaintext di dokumen Firestore klien; dokumen hanya menyimpan label referensi variabel environment (`secretEnvKey`).

## Dirty Dozen Adversarial Payloads (Harus PERMISSION_DENIED)
1. **Unauthenticated read**: Membaca `/customers` tanpa token login.
2. **Unverified email spoof**: Token dengan `email: "umartriwangga@gmail.com"` tetapi `email_verified: false`.
3. **Self-assigned role escalation**: User baru menulis `/users/{ownUid}` dengan `roleId: "super-admin"`.
4. **Branch hop read**: Operator cabang `branch-jkt` menjalankan `list` pada `/invoices` dengan `branchId == "branch-bdg"`.
5. **Shadow field injection**: Create `/customers/{id}` menambahkan field liar `isVipBypass: true`.
6. **ID poisoning**: Create `/branches/{1500_char_junk_id}` dengan karakter tidak valid.
7. **Timestamp forgery**: Create `/invoices/{id}` dengan `createdAt` dari jam klien (bukan `request.time`).
8. **Immutable field hijack**: Update `/customers/{id}` mengubah `createdBy` atau `createdAt`.
9. **Cross-user PII read**: Operator biasa membaca `/users/{otherUid}`.
10. **Array flooding**: Create `/roles/{id}` dengan array `permissions` berisi 500 elemen.
11. **Value poisoning**: Update `/invoices/{id}` mengisi `amount: "gratis"` (bukan number).
12. **Terminal state overwrite**: Operator non-super-admin mengubah invoice dengan `status: "paid"` kembali ke `status: "unpaid"`.
