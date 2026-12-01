import bcrypt from 'bcryptjs';

const password = process.argv[2];

if (!password) {
  console.error('Verwendung: npm run hash-password -- "DeinSicheresPasswort"');
  process.exit(1);
}

const hash = bcrypt.hashSync(password, 12);
console.log('\nGenerierter Bcrypt-Hash für .env (ADMIN_PASSWORD_HASH):');
console.log(hash);
console.log(`\nBeispiel für .env:\nADMIN_USER=admin\nADMIN_PASSWORD_HASH='${hash}'\n`);
