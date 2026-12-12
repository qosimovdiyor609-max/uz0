// Logs into one of the owner's Telegram accounts on this PC and stores the session
// as a Vercel secret, so the cloud bot can send messages from it. Nothing is printed.
import { spawnSync } from 'node:child_process';
import readline from 'node:readline/promises';
import { TelegramClient } from 'telegram';
import { StringSession } from 'telegram/sessions/index.js';

const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
const ask = async (question) => (await rl.question(question)).trim();

function setSecret(name, value) {
  spawnSync('npx', ['--yes', 'vercel', 'env', 'rm', name, 'production', '--yes'], { shell: true, stdio: 'ignore' });
  const result = spawnSync('npx', ['--yes', 'vercel', 'env', 'add', name, 'production'], {
    shell: true,
    input: value,
    stdio: ['pipe', 'inherit', 'inherit'],
  });
  if (result.status !== 0) throw new Error(`${name} saqlanmadi`);
}

process.on('unhandledRejection', (error) => fail(error));
function fail(error) {
  console.log(`\n❌ Xato: ${error?.message || error}`);
  console.log('Oynani yopmang — shu yozuvni skrinshot qilib Claude\'ga yuboring.');
  rl.close();
  process.exitCode = 1;
}

const normalizePhone = (raw) => {
  const digits = raw.replace(/\D/g, '');
  if (digits.length === 9) return `+998${digits}`;
  return `+${digits}`;
};

console.log('\n=== uz0: Telegram akkauntini bulutga ulash ===\n');
const choice = await ask('Qaysi akkaunt? 1 = @GeminiAd, 2 = @Diyorbek_qsv : ');
const envName = choice === '2' ? 'DIYORBEK_SESSION' : 'GEMINIAD_SESSION';

console.log('\nAPI ID va API hash: my.telegram.org -> API development tools (uz0 da ishlatganingiz).');
const apiId = Number(await ask('API ID: '));
const apiHash = await ask('API hash: ');
if (!apiId || !/^[0-9a-f]{32}$/i.test(apiHash)) throw new Error('API ID yoki hash noto‘g‘ri');

const client = new TelegramClient(new StringSession(''), apiId, apiHash, { connectionRetries: 3, deviceModel: 'uz0 cloud' });
client.setLogLevel('error');
await client.start({
  phoneNumber: async () => normalizePhone(await ask('Telefon raqam (masalan +998901234567): ')),
  phoneCode: () => ask('Telegramga kelgan kod: '),
  password: () => ask('2 bosqichli parol (bo‘lmasa Enter): '),
  onError: async (error) => {
    console.log('Xato:', error.message);
    return /PHONE_CODE_EXPIRED|AUTH_RESTART|FLOOD/.test(error.message); // stop on fatal errors
  },
});
const me = await client.getMe();
const session = client.session.save();
await client.disconnect();
await client.destroy();
console.log(`\nKirildi: @${me.username || me.firstName}. Vercel'ga saqlanmoqda...`);

setSecret('TG_API_ID', String(apiId));
setSecret('TG_API_HASH', apiHash);
setSecret(envName, session);

console.log('\nSaytga joylanmoqda...');
spawnSync('npx', ['--yes', 'vercel', 'deploy', '--prod', '--yes'], { shell: true, stdio: 'inherit' });
console.log('\nTayyor! Claude\'ga yozing.');
rl.close();
