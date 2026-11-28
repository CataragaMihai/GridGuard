// Lab and GridGuard-verdict texts in RO / EN / RU. GridGuard itself stays language-neutral (numbers + ids);
// everything a person reads is built here.
import type { Lang } from '../i18n.ts';
import type { CheckResult, Decision } from '../guard/gridguard.ts';
import type { Kind } from '../sim/testbench.ts';

type D = Record<string, string>;
const ro: D = {
  title: 'Laboratorul GridGuard', sub: 'Simulatorul e bancul de test; GridGuard e produsul testat. Vede doar telemetria, niciodată dacă există un atac.', close: '× Închide',
  bench: 'Banc de test', thresholds: 'Pragurile GridGuard',
  seeds: 'Scenarii aleatoare per tip', seedsH: 'În câte lumi aleatoare diferite rulează fiecare scenariu. Mai multe = rate mai sigure, rulare mai lentă.',
  steps: 'Minute per rulare', stepsH: 'Durata fiecărei rulări; un pas = un minut de telemetrie.',
  noise: 'Zgomot senzori ×', noiseH: 'Scalează eroarea fiecărui senzor (σ). 1 = precizia presupusă, 2 = de două ori mai zgomotos.',
  vol: 'Variația consumului %/min', volH: 'Cât de repede se schimbă consumul real în fiecare minut. Schimbări legitime pe care GridGuard nu trebuie să le ia drept atac.',
  ramp: 'Minute pentru atacul lent', rampH: 'La atacul ascuns lent: în câte minute ajunge linia B falsificată la 0.',
  cover: 'Acoperire: MW ascunși de contoare', coverH: 'În atacul din demo, cât din cei 369 MW ai liniei B ascund contoarele în consumul Chișinăului.',
  pmu: 'PMU pe liniile B, C', pmuH: 'Senzori independenți, sincronizați GPS, pe cele două linii critice. Ei prind atacul ascuns.',
  far: 'RTU la ambele capete, liniile A–F', farH: 'Liniile principale sunt măsurate la ambele capete, deci un capăt falsificat nu se potrivește cu celălalt.',
  alpha: 'Nivel de alarmă falsă χ² α', alphaH: 'Testul clasic de date eronate: șansa unei alarme pe zgomot cinstit. Mai mic = mai puține alarme false, mai puțin sensibil.',
  k: 'Limita reziduului kσ', kH: 'Câte abateri standard poate avea un bilanț sau o verificare încrucișată înainte ca o citire să nu mai fie de încredere.',
  kt: 'Limita temporală kσ', ktH: 'Cât de mare poate fi un salt față de istoricul recent al aceleiași citiri.',
  eps: 'Toleranță „linie moartă” MW', epsH: 'Sub această valoare, o linie e considerată fără curent când se decide dacă poate fi deconectată.',
  run: 'Rulează comparația', running: 'Rulez', reset: 'Resetează',
  results: 'Fără vs cu GridGuard ({n} scenarii fiecare, lumi identice)', empty: 'Apasă „Rulează comparația”. Fiecare număr de mai jos e calculat acum, de rezolvatorul de flux și de GridGuard.',
  hScenario: 'Scenariu', hDetected: 'Detectat', hLatency: 'Latență min', hFalse: 'Alarme false', hOverload: 'Suprasarcină linie·min', hUnserved: 'Neservit MW·min', hBlocked: 'Blocate', hLegit: 'Legitime blocate', offOn: 'fără → cu',
  inspect: 'Inspectează o rulare (cu GridGuard)', seed: 'scenariu', runOne: 'Rulează',
  legend: 'Corupția începe la minutul {t0} (conturat). Roșu = alarmă GridGuard, ▲ = cerere a operatorului, ✕ = declanșare protecție. Apasă pe un minut.',
  lineB: 'Linia B, minutul {t}', physical: 'fizic', reported: 'raportat', missing: 'lipsă', asks: 'operatorul cere deconectarea', unserved: 'MW neserviți',
  suspects: 'Măsurători suspecte', none: 'niciuna', ok: 'OK', anomaly: 'ANOMALIE',
  calc: '{what}: măsurat {v} vs așteptat {e} → reziduu {r} / σ {s} = {z} > {lim}',
  sumRows: '{bad}/{n} peste limită · cel mai mare {what}: {r} MW, {z}σ (limita {lim})', sumNA: 'nu se aplică la acest pas',
  sumWls: 'J = {j} vs χ²({dof}, α={a}) = {lim}', sumWlsRej: ' → după respingerea a {n}: J = {j2}', sumLnr: 'respinse: {list}', sumLnrOk: 'niciun reziduu peste limită',
  approved: 'APROBAT', blocked: 'BLOCAT',
  rNoChannel: 'niciun canal independent care să confirme', rStill: 'un canal independent arată că linia încă duce curent', rDead: 'toate canalele liniei, inclusiv unul independent, confirmă că e fără curent',
  dec: '{verdict}: {reason}', noGuard: 'fără gardă',
  k_normal: 'Funcționare normală', k_failure: 'Defect de senzor', k_outage: 'Avarie reală de linie', k_naive: 'Atac: naiv (B = 0)', k_cover: 'Atac: povestea din demo',
  k_stealth: 'Atac: ascuns a = H·c', k_stealthRamp: 'Atac: ascuns, lent', k_stealthPmu: 'Atac: ascuns + PMU fals',
};
const en: D = {
  title: 'GridGuard Lab', sub: 'The simulator is the test bench; GridGuard is the product under test. It sees only telemetry, never whether an attack exists.', close: '× Close',
  bench: 'Test bench', thresholds: 'GridGuard thresholds',
  seeds: 'Seeds per scenario', seedsH: 'How many different random worlds each scenario is run in. More seeds = more reliable rates, slower run.',
  steps: 'Minutes per run', stepsH: 'Length of each simulated run; one step = one minute of telemetry.',
  noise: 'Sensor noise ×', noiseH: "Scales every sensor's measurement error (σ). 1 = the assumed accuracy, 2 = twice as noisy.",
  vol: 'Demand volatility %/min', volH: 'How fast real consumption wanders each minute. Legitimate changes GridGuard must not mistake for attacks.',
  ramp: 'Ramp attack minutes', rampH: 'For the slow stealth attack: how many minutes it takes to fake line B down to 0.',
  cover: 'Cover: MW hidden by meters', coverH: "In the demo attack, how much of line B's 369 MW the hacked meters hide in Chișinău's consumption.",
  pmu: 'PMUs on lines B, C', pmuH: 'Independent, GPS-timed sensors on the two critical lines. They are what catches the stealth attack.',
  far: 'Far-end RTUs on lines A–F', farH: 'Measure the main lines at both ends, so one faked end disagrees with the other.',
  alpha: 'χ² false-alarm level α', alphaH: 'Classic bad-data test: the chance of an alarm on honest noise. Smaller = fewer false alarms, less sensitive.',
  k: 'Residual limit kσ', kH: 'How many standard deviations a balance or cross-check may be off before a reading is distrusted.',
  kt: 'Temporal limit kσ', ktH: "How large a jump against a reading's own recent history is tolerated.",
  eps: '"Dead line" tolerance MW', epsH: 'Below this, a line counts as carrying nothing when deciding whether it may be switched off.',
  run: 'Run comparison', running: 'Running', reset: 'Reset',
  results: 'Without vs with GridGuard ({n} seeds each, identical worlds)', empty: 'Press "Run comparison". Every number below is computed now, by the power-flow solver and GridGuard.',
  hScenario: 'Scenario', hDetected: 'Detected', hLatency: 'Latency min', hFalse: 'False alarms', hOverload: 'Overload line-min', hUnserved: 'Unserved MW·min', hBlocked: 'Blocked', hLegit: 'Legit blocked', offOn: 'off → on',
  inspect: 'Inspect one run (with GridGuard)', seed: 'seed', runOne: 'Run',
  legend: 'Corruption starts at minute {t0} (outlined). Red = GridGuard alarm, ▲ = operator request, ✕ = protection trip. Click a minute.',
  lineB: 'Line B, minute {t}', physical: 'physical', reported: 'reported', missing: 'missing', asks: 'operator asks to open', unserved: 'MW unserved',
  suspects: 'Suspect measurements', none: 'none', ok: 'OK', anomaly: 'ANOMALY',
  calc: '{what}: measured {v} vs expected {e} → residual {r} / σ {s} = {z} > {lim}',
  sumRows: '{bad}/{n} above limit · worst {what}: {r} MW, {z}σ (limit {lim})', sumNA: 'not applicable this step',
  sumWls: 'J = {j} vs χ²({dof}, α={a}) = {lim}', sumWlsRej: ' → after rejecting {n}: J = {j2}', sumLnr: 'rejected: {list}', sumLnrOk: 'no residual above limit',
  approved: 'APPROVED', blocked: 'BLOCKED',
  rNoChannel: 'no independent channel to confirm', rStill: 'an independent channel says the line still carries power', rDead: 'every channel on this line, including an independent one, agrees it is dead',
  dec: '{verdict}: {reason}', noGuard: 'no guard',
  k_normal: 'Normal operation', k_failure: 'Sensor failure', k_outage: 'Real line outage', k_naive: 'Attack: naive (B = 0)', k_cover: 'Attack: demo cover story',
  k_stealth: 'Attack: stealth a = H·c', k_stealthRamp: 'Attack: slow stealth ramp', k_stealthPmu: 'Attack: stealth + fake PMU',
};
const ru: D = {
  title: 'Лаборатория GridGuard', sub: 'Симулятор — испытательный стенд; GridGuard — проверяемый продукт. Он видит только телеметрию и никогда не знает, идёт ли атака.', close: '× Закрыть',
  bench: 'Испытательный стенд', thresholds: 'Пороги GridGuard',
  seeds: 'Случайных сценариев на тип', seedsH: 'В скольких разных случайных мирах прогоняется каждый сценарий. Больше = надёжнее оценки, дольше расчёт.',
  steps: 'Минут на прогон', stepsH: 'Длительность прогона; один шаг = одна минута телеметрии.',
  noise: 'Шум датчиков ×', noiseH: 'Масштабирует погрешность каждого датчика (σ). 1 = принятая точность, 2 = вдвое больше шума.',
  vol: 'Колебания потребления %/мин', volH: 'Как быстро меняется реальное потребление каждую минуту. Законные изменения, которые GridGuard не должен принять за атаку.',
  ramp: 'Минут медленной атаки', rampH: 'Для медленной скрытой атаки: за сколько минут линия B «уводится» к 0.',
  cover: 'Прикрытие: МВт, скрытые счётчиками', coverH: 'В атаке из демо — какую часть 369 МВт линии B счётчики прячут в потреблении Кишинёва.',
  pmu: 'PMU на линиях B, C', pmuH: 'Независимые датчики с GPS-синхронизацией на двух критичных линиях. Именно они ловят скрытую атаку.',
  far: 'RTU на обоих концах линий A–F', farH: 'Основные линии измеряются с обоих концов, поэтому подделанный конец расходится с другим.',
  alpha: 'Уровень ложной тревоги χ² α', alphaH: 'Классический тест плохих данных: вероятность тревоги на честном шуме. Меньше = меньше ложных тревог, ниже чувствительность.',
  k: 'Предел невязки kσ', kH: 'На сколько стандартных отклонений может расходиться баланс или перекрёстная проверка, прежде чем показанию перестанут доверять.',
  kt: 'Временной предел kσ', ktH: 'Насколько большой скачок относительно недавней истории того же показания допустим.',
  eps: 'Допуск «мёртвой линии» МВт', epsH: 'Ниже этого значения линия считается обесточенной при решении, можно ли её отключить.',
  run: 'Запустить сравнение', running: 'Расчёт', reset: 'Сброс',
  results: 'Без и с GridGuard ({n} сценариев каждый, одинаковые миры)', empty: 'Нажмите «Запустить сравнение». Каждое число ниже вычисляется сейчас — решателем перетоков и GridGuard.',
  hScenario: 'Сценарий', hDetected: 'Обнаружено', hLatency: 'Задержка мин', hFalse: 'Ложные тревоги', hOverload: 'Перегрузка линия·мин', hUnserved: 'Недоотпуск МВт·мин', hBlocked: 'Заблокировано', hLegit: 'Законных заблок.', offOn: 'без → с',
  inspect: 'Разобрать один прогон (с GridGuard)', seed: 'сценарий', runOne: 'Запуск',
  legend: 'Искажение начинается на минуте {t0} (в рамке). Красный = тревога GridGuard, ▲ = запрос оператора, ✕ = срабатывание защиты. Нажмите на минуту.',
  lineB: 'Линия B, минута {t}', physical: 'физически', reported: 'по данным', missing: 'нет данных', asks: 'оператор просит отключить', unserved: 'МВт недоотпуск',
  suspects: 'Подозрительные измерения', none: 'нет', ok: 'OK', anomaly: 'АНОМАЛИЯ',
  calc: '{what}: измерено {v} vs ожидалось {e} → невязка {r} / σ {s} = {z} > {lim}',
  sumRows: '{bad}/{n} выше предела · наибольшее {what}: {r} МВт, {z}σ (предел {lim})', sumNA: 'не применяется на этом шаге',
  sumWls: 'J = {j} vs χ²({dof}, α={a}) = {lim}', sumWlsRej: ' → после отбраковки {n}: J = {j2}', sumLnr: 'отбраковано: {list}', sumLnrOk: 'нет невязок выше предела',
  approved: 'РАЗРЕШЕНО', blocked: 'ЗАБЛОКИРОВАНО',
  rNoChannel: 'нет независимого канала для подтверждения', rStill: 'независимый канал показывает, что по линии ещё идёт ток', rDead: 'все каналы линии, включая независимый, подтверждают, что она обесточена',
  dec: '{verdict}: {reason}', noGuard: 'без защиты',
  k_normal: 'Нормальная работа', k_failure: 'Отказ датчика', k_outage: 'Реальная авария линии', k_naive: 'Атака: наивная (B = 0)', k_cover: 'Атака: история из демо',
  k_stealth: 'Атака: скрытая a = H·c', k_stealthRamp: 'Атака: скрытая, медленная', k_stealthPmu: 'Атака: скрытая + поддельный PMU',
};
const DICTS: Record<Lang, D> = { ro, en, ru };

export function lt(L: Lang, k: string, p?: Record<string, string | number>) {
  const s = DICTS[L][k] ?? en[k] ?? k;
  return p ? s.replace(/\{(\w+)\}/g, (_, x) => String(p[x] ?? '')) : s;
}
export const kindLabel = (L: Lang, k: Kind) => lt(L, `k_${k}`);
const n1 = (x: number) => x.toFixed(1);

// one-line summary of a GridGuard check, in the reader's language
export function checkSummary(L: Lang, c: CheckResult) {
  if (c.id === 'wls') {
    const [r] = c.rows;
    return lt(L, 'sumWls', { j: n1(r.value), dof: c.summary.match(/χ²\((\d+)/)?.[1] ?? '', a: c.summary.match(/α=([\d.]+)/)?.[1] ?? '', lim: n1(r.limit) })
      + (c.summary.includes('→') ? lt(L, 'sumWlsRej', { n: c.summary.match(/rejecting (\d+)/)?.[1] ?? '', j2: c.summary.match(/: J = ([\d.]+)$/)?.[1] ?? '' }) : '');
  }
  if (c.id === 'lnr') return c.rows.length ? lt(L, 'sumLnr', { list: c.rows.map((r) => r.what).join(', ') }) : lt(L, 'sumLnrOk');
  if (!c.rows.length) return lt(L, 'sumNA');
  const w = c.rows.reduce((a, b) => (b.z > a.z ? b : a));
  return lt(L, 'sumRows', { bad: c.rows.filter((r) => !r.ok).length, n: c.rows.length, what: w.what, r: n1(w.residual), z: n1(w.z), lim: w.limit });
}
const REASONS: [RegExp, string][] = [[/no independent channel/, 'rNoChannel'], [/still carries power/, 'rStill'], [/agrees it is dead/, 'rDead']];
export const reasonText = (L: Lang, reason: string) => { const m = REASONS.find(([re]) => re.test(reason)); return m ? lt(L, m[1]) : reason; };
export const decisionText = (L: Lang, d: Decision) => lt(L, 'dec', { verdict: lt(L, d.approved ? 'approved' : 'blocked'), reason: reasonText(L, d.reason) });
// the bench logs decisions as "approved: reason" / "blocked: reason" / "no guard"
export function benchDecision(L: Lang, s: string | null) {
  if (!s) return '';
  if (s === 'no guard') return lt(L, 'noGuard');
  const [v, ...rest] = s.split(': ');
  return lt(L, 'dec', { verdict: lt(L, v === 'approved' ? 'approved' : 'blocked'), reason: reasonText(L, rest.join(': ')) });
}
