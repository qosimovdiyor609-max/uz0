// "Who is this?" check for the owner: what Telegram itself shows about an account,
// read with the owner's own session. Helps spot scammers who write to him.
import { parsePhoneNumberFromString } from 'libphonenumber-js/min';
import { Api, TelegramClient } from 'telegram';
import { StringSession } from 'telegram/sessions/index.js';

// Rough sign-up time by user id (ids grow over time); only an estimate.
const ID_ERAS = [
  [100_000_000, '2013–2014'],
  [300_000_000, '2015–2016'],
  [700_000_000, '2017–2018'],
  [1_300_000_000, '2019–2020'],
  [2_000_000_000, '2020–2021'],
  [5_500_000_000, '2021–2022'],
  [6_500_000_000, '2023'],
  [7_500_000_000, '2024'],
  [Infinity, '2025 yoki yangiroq'],
];

const era = (id) => ID_ERAS.find(([limit]) => Number(id) < limit)[1];
const regionName = new Intl.DisplayNames(['uz'], { type: 'region' });

function phoneInfo(phone) {
  if (!phone) return 'yashirin (Telegram ko‘rsatmaydi)';
  const parsed = parsePhoneNumberFromString(`+${String(phone).replace(/^\+/, '')}`);
  if (!parsed?.country) return `+${phone} (davlat aniqlanmadi)`;
  return `+${phone} — ${regionName.of(parsed.country)} (+${parsed.countryCallingCode})`;
}

/** Usernames resolve directly; a bare numeric ID only resolves for people this account has seen. */
async function resolve(client, target) {
  const query = /^\d+$/.test(target) ? BigInt(target) : target;
  try {
    return await client.getEntity(query);
  } catch {
    if (typeof query !== 'bigint') return null;
  }
  // A fresh session knows nobody; loading recent chats teaches it the people who wrote to the owner.
  try {
    await client.getDialogs({ limit: 300 });
    return await client.getEntity(query);
  } catch {
    return null;
  }
}

export async function lookupUser(target) {
  const session = process.env.DIYORBEK_SESSION || process.env.GEMINIAD_SESSION;
  if (!session) return 'Tekshirish uchun akkaunt ulanmagan (akkaunt.cmd).';
  const client = new TelegramClient(new StringSession(session), Number(process.env.TG_API_ID), process.env.TG_API_HASH, {
    connectionRetries: 2,
    deviceModel: 'uz0 cloud',
  });
  client.setLogLevel('error');
  try {
    await client.connect();
    const entity = await resolve(client, target);
    if (!entity) {
      return /^\d+$/.test(target)
        ? `ID ${target} topilmadi. ID bo‘yicha faqat sizga yozgan yoki siz bilan bir guruhda bo‘lgan odamni topa olaman.`
        : `${target} topilmadi (username noto‘g‘ri yoki o‘chirilgan).`;
    }
    if (!(entity instanceof Api.User)) return `${target} — bu odam emas (kanal yoki guruh).`;
    const full = await client.invoke(new Api.users.GetFullUser({ id: entity }));
    const common = await client
      .invoke(new Api.messages.GetCommonChats({ userId: entity, maxId: 0, limit: 10 }))
      .then((result) => result.chats.map((chat) => chat.title).filter(Boolean))
      .catch(() => []);
    const about = full.fullUser?.about;
    const warnings = [
      entity.scam && '🚨 Telegram SCAM (firibgar) deb belgilagan!',
      entity.fake && '🚨 Telegram FAKE (soxta) deb belgilagan!',
      entity.restricted && '⚠️ Akkaunt cheklangan.',
      entity.deleted && '⚠️ Akkaunt o‘chirilgan.',
      !entity.photo && 'ℹ️ Profil rasmi yo‘q.',
      era(entity.id).startsWith('202') && Number(entity.id) > 6_500_000_000 && 'ℹ️ Juda yangi akkaunt.',
    ].filter(Boolean);
    const name = [entity.firstName, entity.lastName].filter(Boolean).join(' ') || '—';
    return [
      `🔎 **${entity.username ? '@' + entity.username : target}**`,
      `**Ism:** ${name}`,
      `**ID:** \`${entity.id}\` (ochilgan: taxminan ${era(entity.id)})`,
      `**Telefon:** ${phoneInfo(entity.phone)}`,
      `**Turi:** ${entity.bot ? 'bot' : 'odam'}${entity.premium ? ', Premium' : ''}${entity.verified ? ', tasdiqlangan ✅' : ''}`,
      `**Siz bilan umumiy guruhlar:** ${full.fullUser?.commonChatsCount ?? 0}${common.length ? ` — ${common.join(', ')}` : ''}`,
      about ? `**Bio:** ${about.slice(0, 200)}` : null,
      warnings.length ? `\n${warnings.join('\n')}` : '\nTelegram bu akkauntni firibgar deb belgilamagan.',
    ]
      .filter((line) => line !== null)
      .join('\n');
  } finally {
    await client.disconnect().catch(() => {});
    await client.destroy().catch(() => {});
  }
}
