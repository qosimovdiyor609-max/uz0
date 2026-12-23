import kino from './kino.js';
import shop from './shop.js';
import anketa from './anketa.js';
import { support, anonim } from './support.js';
import donat from './donat.js';
import quiz from './quiz.js';
import autoreply from './autoreply.js';
import giveaway from './giveaway.js';
import referal from './referal.js';

export const TEMPLATES = [shop, kino, anketa, support, anonim, donat, quiz, autoreply, giveaway, referal];
export const byId = Object.fromEntries(TEMPLATES.map(t => [t.id, t]));
