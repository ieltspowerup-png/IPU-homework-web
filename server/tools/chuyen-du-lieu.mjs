// Lệnh chạy: node server/tools/chuyen-du-lieu.mjs [--xem-truoc]. Xem HUONG-DAN-CHUYEN-DU-LIEU.md.
import { main } from './transfer.mjs';

process.exitCode = await main(process.argv.slice(2), process.env);
