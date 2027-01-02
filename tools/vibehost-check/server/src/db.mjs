// Mọi yêu cầu đọc ghi của người dùng đi qua đây: một giao dịch, đặt danh tính cho RLS, rồi hạ quyền.
export function asUser(db, userId, fn) {
  return db.transaction(async tx => {
    const role = userId ? 'authenticated' : 'anon';
    const claims = JSON.stringify(userId ? { sub: userId, role } : { role });
    await tx.query(`select set_config('request.jwt.claims', $1, true)`, [claims]);
    await tx.query(`set local role ${role}`);
    await tx.query(`set local timezone = 'UTC'`); // ngày giờ trả về cùng dạng với Supabase
    // Một câu lệnh nặng hay khoá kẹt không được giữ kết nối mãi (Supabase cũng giới hạn như vậy).
    await tx.query(`set local statement_timeout = '${userId ? '15s' : '3s'}'`);
    await tx.query(`set local lock_timeout = '5s'`);
    return fn(tx);
  });
}
