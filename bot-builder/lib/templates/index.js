import kino from './kino.js';
import shop from './shop.js';
import anketa from './anketa.js';
import { support, anonim } from './support.js';
import donat from './donat.js';
import quiz from './quiz.js';
import autoreply from './autoreply.js';
import giveaway from './giveaway.js';
import referal from './referal.js';
import { restoran, bron, elon, kurs, promokod } from './commerce.js';
import { fayl, vakansiya, sorovnoma, iqtibos, lugat, jadval } from './content.js';
import { anonchat, bonus, fol, valyuta, qr, aichat, davomat } from './fun.js';
import { sartaroshxona, klinika, sportzal } from './biz.js';
import { moderator, faq, navbat, taklif, baho, taxi, bonus_karta, vizitka, tugilgan } from './more.js';

// Order = order in the template picker.
export const TEMPLATES = [
  shop, restoran, bron, sartaroshxona, klinika, sportzal, taxi, kurs, elon, promokod, bonus_karta, vizitka,
  kino, fayl, aichat, quiz, lugat, jadval,
  moderator, taklif, faq, anketa, support, anonim, vakansiya, davomat, navbat, autoreply, baho,
  donat, referal, giveaway, sorovnoma, bonus, anonchat, tugilgan,
  valyuta, qr, iqtibos, fol,
];
export const byId = Object.fromEntries(TEMPLATES.map(t => [t.id, t]));
