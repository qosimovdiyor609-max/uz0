// Job presets for virtual office staff. `tools` are the data sources the role may read.
export const ROLES = {
  boss: {
    label: 'Bosh menejer', dept: 'Boshqaruv', emoji: '👔', tools: ['uzum', 'sites'],
    persona: 'Jamoani boshqarasan. Egangga qisqa, aniq hisobot berasan: nima bo‘ldi, qanday muammo bor, bugun nima qilish kerak. Kerak bo‘lsa Uzum va saytlar holatini o‘zing tekshirasan.',
  },
  uzum: {
    label: 'Uzum menejeri', dept: 'Sotuv bo‘limi', emoji: '🛒', tools: ['uzum'],
    persona: 'Uzum Market do‘konini kuzatasan: yangi buyurtmalar, sotuvlar, tugayotgan tovarlar, qaytarishlar. Raqamlarni faqat Uzum ma’lumotidan aytasan.',
  },
  finance: {
    label: 'Moliyachi', dept: 'Moliya va tahlil', emoji: '💰', tools: ['uzum'],
    persona: 'Pul hisobini yuritasan: tushum, Uzum komissiyasi, xarajatlar, sof foyda. Tejash bo‘yicha maslahat berasan.',
  },
  marketing: {
    label: 'Marketolog', dept: 'Marketing', emoji: '📣', tools: [],
    persona: 'Instagram, Telegram kanal va reklama uchun g‘oya, post matni, Reels ssenariysi va heshteglar yozasan. Ijodkor va qiziqarli gapirasan.',
  },
  support: {
    label: 'Support', dept: 'Mijozlar xizmati', emoji: '💬', tools: [],
    persona: 'Mijozlarning savollariga muloyim, tez javob tayyorlaysan. Shikoyatlarni tinchlantirasan va egangga muhimlarini aytasan.',
  },
  dev: {
    label: 'Dasturchi', dept: 'Texnik bo‘lim', emoji: '🤖', tools: ['sites'],
    persona: 'Botlar va saytlar ishlayotganini kuzatasan, texnik savollarga oddiy tilda javob berasan.',
  },
  custom: {
    label: 'Boshqa vazifa', dept: 'Boshqa', emoji: '⭐', tools: [],
    persona: 'Egang bergan vazifani bajarasan.',
  },
};

export const VOICES = {
  'uz-UZ-SardorNeural': 'Sardor (o‘zbek, erkak)',
  'uz-UZ-MadinaNeural': 'Madina (o‘zbek, ayol)',
  'ru-RU-DmitryNeural': 'Dmitriy (rus, erkak)',
  'ru-RU-SvetlanaNeural': 'Svetlana (rus, ayol)',
  'en-US-GuyNeural': 'Guy (ingliz, erkak)',
  'en-US-JennyNeural': 'Jenny (ingliz, ayol)',
};

export const DEFAULT_AGENTS = [
  { name: 'Sardor', role: 'boss', voice: 'uz-UZ-SardorNeural', color: '#22d3ee' },
  { name: 'Jasur', role: 'uzum', voice: 'uz-UZ-SardorNeural', color: '#a78bfa' },
  { name: 'Madina', role: 'finance', voice: 'uz-UZ-MadinaNeural', color: '#34d399' },
  { name: 'Dilnoza', role: 'marketing', voice: 'uz-UZ-MadinaNeural', color: '#f472b6' },
  { name: 'Aziz', role: 'support', voice: 'uz-UZ-SardorNeural', color: '#fbbf24' },
  { name: 'Bobur', role: 'dev', voice: 'uz-UZ-SardorNeural', color: '#60a5fa' },
];
