// What the extended meter view says: the specifications of the ADDAX AD11A.1-14-1 (ADD GRUP datasheet, 2022 edition)
// and the list of parts you can fly to. Three languages in one tuple: [en, ro, ru].
import type { Lang } from '../i18n.ts';
import type { PartId } from './Meter3D.ts';

type T3 = [string, string, string];
const IX: Record<Lang, number> = { en: 0, ro: 1, ru: 2 };
export const pick = (l: Lang, v: string | T3) => (typeof v === 'string' ? v : v[IX[l]]);

export interface Section { id: string; title: T3; rows: [T3 | string, T3 | string][] }

export const SPECS: Section[] = [
  { id: 'id', title: ['The meter', 'Contorul', 'Счётчик'], rows: [
    [['Model', 'Model', 'Модель'], 'ADDAX AD11A.1-14-1'],
    [['Maker', 'Producător', 'Производитель'], ['ADD GRUP, Chișinău · made in Moldova', 'ADD GRUP, Chișinău · fabricat în Moldova', 'ADD GRUP, Кишинёв · сделано в Молдове']],
    [['Type', 'Tip', 'Тип'], ['Single-phase, direct connected, multi-function, multi-tariff', 'Monofazat, conectare directă, multifuncțional, multitarif', 'Однофазный, прямого включения, многофункциональный, многотарифный']],
    [['Use', 'Utilizare', 'Применение'], ['AMI/AMR smart metering (remote reading and control)', 'Contorizare inteligentă AMI/AMR (citire și comandă la distanță)', 'Умный учёт AMI/AMR (дистанционное считывание и управление)']],
    [['In Moldova', 'În Moldova', 'В Молдове'], ['Seen in the Ministry of Energy photos of the UNDP/Italy pilot cabinets (2024)', 'Văzut în fotografiile Ministerului Energiei din dulapurile pilotului PNUD/Italia (2024)', 'Виден на фото Министерства энергетики из шкафов пилота ПРООН/Италии (2024)']],
  ] },
  { id: 'meas', title: ['Measurement', 'Măsurare', 'Измерения'], rows: [
    [['Active energy', 'Energie activă', 'Активная энергия'], ['Class B (1), import and export', 'Clasa B (1), import și export', 'Класс B (1), приём и отдача']],
    [['Reactive energy', 'Energie reactivă', 'Реактивная энергия'], ['Class 2, four quadrants', 'Clasa 2, patru cadrane', 'Класс 2, четыре квадранта']],
    [['Voltage', 'Tensiune', 'Напряжение'], '230 V · 0.7 … 1.2 Un'],
    [['Current', 'Curent', 'Ток'], 'Iref 5 A · Imax 80 A · Imin 0.05 Iref'],
    [['Starting current', 'Curent de pornire', 'Ток чувствительности'], ['0.004 Iref active · 0.005 Iref reactive', '0,004 Iref activ · 0,005 Iref reactiv', '0,004 Iref активн. · 0,005 Iref реактивн.']],
    [['Frequency', 'Frecvență', 'Частота'], '50 Hz'],
    [['Pulse output', 'Ieșire de impulsuri', 'Импульсный выход'], '1000 imp/kWh · 1000 imp/kvarh (2 LED)'],
    [['Also measured', 'Se mai măsoară', 'Также измеряет'], ['Voltage, current, neutral current, THD, sags, swells, outages, frequency, max demand', 'Tensiune, curent, curent de nul, THD, goluri, creșteri, întreruperi, frecvență, putere maximă', 'Напряжение, ток, ток нейтрали, THD, провалы, всплески, перерывы, частота, максимальная мощность']],
    [['Tariffs and profiles', 'Tarife și profile', 'Тарифы и профили'], ['Up to 6 tariffs, 12 changeovers a day; interval profiles 5 to 60 min', 'Până la 6 tarife, 12 comutări pe zi; profile pe intervale de 5 până la 60 min', 'До 6 тарифов, 12 переключений в сутки; интервальные профили 5–60 мин']],
  ] },
  { id: 'comm', title: ['Communication', 'Comunicație', 'Связь'], rows: [
    [['Protocol', 'Protocol', 'Протокол'], ['DLMS/COSEM with OBIS codes (open, standard data model)', 'DLMS/COSEM cu coduri OBIS (model de date standard, deschis)', 'DLMS/COSEM с кодами OBIS (открытая стандартная модель данных)']],
    [['PLC modem', 'Modem PLC', 'PLC-модем'], ['Built in. PRIME 1.3.6 / 1.4 (ITU-T G.9904) or G3-PLC (G.9903); the firmware decides which', 'Integrat. PRIME 1.3.6 / 1.4 (ITU-T G.9904) sau G3-PLC (G.9903); firmware-ul decide care', 'Встроенный. PRIME 1.3.6 / 1.4 (ITU-T G.9904) или G3-PLC (G.9903); выбирает прошивка']],
    [['The pilot tender', 'Licitația pilotului', 'Тендер пилота'], ['Asks for PRIME 1.4 meters and PRIME 1.4 data concentrators (UNDP ITB26/03280)', 'Cere contoare și concentratoare PRIME 1.4 (PNUD ITB26/03280)', 'Требует счётчики и концентраторы PRIME 1.4 (ПРООН ITB26/03280)']],
    [['PLC bands', 'Benzi PLC', 'Диапазоны PLC'], 'CENELEC A (3–95 kHz) · FCC (154–487 kHz)'],
    [['PLC data rate', 'Viteză PLC', 'Скорость PLC'], ['PRIME 1.3.6: 21.4–64.3 kbps · PRIME 1.4: 5.4–64.3 kbps per channel · G3: up to 44 kbps (CENELEC A), 230 kbps (FCC)', 'PRIME 1.3.6: 21,4–64,3 kbps · PRIME 1.4: 5,4–64,3 kbps pe canal · G3: până la 44 kbps (CENELEC A), 230 kbps (FCC)', 'PRIME 1.3.6: 21,4–64,3 кбит/с · PRIME 1.4: 5,4–64,3 кбит/с на канал · G3: до 44 кбит/с (CENELEC A), 230 кбит/с (FCC)']],
    [['Optical port', 'Port optic', 'Оптический порт'], ['IEC 62056-21, up to 38 400 bps, password protected; used by technicians', 'IEC 62056-21, până la 38 400 bps, protejat cu parolă; folosit de tehnicieni', 'IEC 62056-21, до 38 400 бит/с, защищён паролем; для техников']],
    [['RS-485', 'RS-485', 'RS-485'], ['Up to 19 200 bps through a mini-USB socket (extension module, also powers it) or WAGO terminals', 'Până la 19 200 bps prin soclu mini-USB (modul de extensie, îl alimentează) sau borne WAGO', 'До 19 200 бит/с через разъём mini-USB (модуль расширения, питает его) или клеммы WAGO']],
  ] },
  { id: 'sec', title: ['Security', 'Securitate', 'Безопасность'], rows: [
    [['Encryption', 'Criptare', 'Шифрование'], ['AES-GCM-128 security suite for communication', 'Suită de securitate AES-GCM-128 pentru comunicație', 'Набор защиты AES-GCM-128 для обмена данными']],
    [['Access', 'Acces', 'Доступ'], ['Rights per role, assigned from the head-end system', 'Drepturi pe roluri, atribuite din sistemul central', 'Права по ролям, назначаются из центральной системы']],
    [['Firmware', 'Firmware', 'Прошивка'], ['Protected; remote or optical-port update; update events logged', 'Protejat; actualizare la distanță sau prin port optic; actualizările se înregistrează', 'Защищена; обновление удалённо или через оптопорт; обновления журналируются']],
    [['Optical-port login', 'Autentificare port optic', 'Вход через оптопорт'], ['Password, with the option to block after failed attempts', 'Parolă, cu posibilitatea de blocare după încercări eșuate', 'Пароль, с блокировкой после неудачных попыток']],
    [['In this simulation', 'În această simulare', 'В этой симуляции'], ['The attack assumes the factory password at the optical port was never changed', 'Atacul presupune că parola din fabrică de la portul optic nu a fost schimbată', 'Атака предполагает, что заводской пароль оптопорта не меняли']],
  ] },
  { id: 'tamper', title: ['Tamper protection', 'Protecție la fraudă', 'Защита от вмешательства'], rows: [
    [['Covers', 'Capace', 'Крышки'], ['Sensors for the meter cover and the terminal-block cover; protective seals', 'Senzori pentru capacul contorului și al bornelor; sigilii de protecție', 'Датчики крышки счётчика и клеммной крышки; пломбы']],
    [['Magnetic field', 'Câmp magnetic', 'Магнитное поле'], ['Hall sensor for strong external magnets', 'Senzor Hall pentru magneți externi puternici', 'Датчик Холла для сильных внешних магнитов']],
    [['Differential current', 'Curent diferențial', 'Дифференциальный ток'], ['Shunt in the phase, current transformer in the neutral: a bypass shows as a difference', 'Șunt în fază, transformator de curent în nul: ocolirea apare ca diferență', 'Шунт в фазе, трансформатор тока в нейтрали: обход виден как разность']],
    [['Also', 'De asemenea', 'Также'], ['Reverse connection detection; every event is time-stamped and logged', 'Detectarea conectării inverse; fiecare eveniment are marcă de timp și este înregistrat', 'Обнаружение обратного подключения; каждое событие получает метку времени']],
  ] },
  { id: 'power', title: ['Load control and power', 'Comandă sarcină și alimentare', 'Управление нагрузкой и питание'], rows: [
    [['Relay', 'Releu', 'Реле'], ['Built in, 80 A: remote command, local condition or the push button', 'Integrat, 80 A: comandă la distanță, condiție locală sau butonul', 'Встроенное, 80 А: команда по сети, локальное условие или кнопка']],
    [['Own consumption', 'Consum propriu', 'Собственное потребление'], ['Voltage circuit 2 W / 10 VA · current circuit 1 VA', 'Circuit de tensiune 2 W / 10 VA · circuit de curent 1 VA', 'Цепь напряжения 2 Вт / 10 ВА · цепь тока 1 ВА']],
    [['Clock', 'Ceas', 'Часы'], ['32 kHz quartz, ≤ 0.5 s per day; backup battery lasts 20 years or more', 'Cuarț 32 kHz, ≤ 0,5 s pe zi; bateria de rezervă durează 20 de ani sau mai mult', 'Кварц 32 кГц, ≤ 0,5 с в сутки; резервная батарея служит 20 лет и более']],
    [['Display', 'Afișaj', 'Дисплей'], ['LCD, 8 digits, OBIS codes, configurable backlight', 'LCD, 8 cifre, coduri OBIS, iluminare configurabilă', 'ЖК, 8 разрядов, коды OBIS, настраиваемая подсветка']],
  ] },
  { id: 'mech', title: ['Mechanics and environment', 'Mecanică și mediu', 'Конструкция и среда'], rows: [
    [['Size', 'Dimensiuni', 'Размеры'], '127.5 × 213.5 × 62 mm'],
    [['Housing', 'Carcasă', 'Корпус'], ['Light-tone non-flammable polycarbonate; clear meter cover, separate terminal cover', 'Policarbonat ignifug, culoare deschisă; capac transparent, capac separat pentru borne', 'Светлый негорючий поликарбонат; прозрачная крышка, отдельная клеммная крышка']],
    [['Terminals', 'Borne', 'Клеммы'], ['DIN 43857 block, clamps for conductors up to 8 mm', 'Bloc DIN 43857, cleme pentru conductoare până la 8 mm', 'Колодка DIN 43857, зажимы для проводов до 8 мм']],
    [['Mounting', 'Montare', 'Монтаж'], ['3 fixing points (105 mm slots and a hanging bracket) or 35 mm DIN rail', '3 puncte de fixare (fante la 105 mm și un cârlig) sau șină DIN 35 mm', '3 точки крепления (пазы 105 мм и подвес) или DIN-рейка 35 мм']],
    [['Protection', 'Protecție', 'Защита'], 'IP54 · −40 … +70 °C'],
    [['Tests', 'Teste', 'Испытания'], ['Insulation 4 kV · shock 12 kV · ESD 15 kV · surge 6 kV · burst 4 kV', 'Izolație 4 kV · șoc 12 kV · ESD 15 kV · supratensiune 6 kV · rafale 4 kV', 'Изоляция 4 кВ · импульс 12 кВ · ESD 15 кВ · surge 6 кВ · пачки 4 кВ']],
    [['Lifetime', 'Durată de viață', 'Срок службы'], ['At least 20 years', 'Cel puțin 20 de ani', 'Не менее 20 лет']],
  ] },
];

// the maker's own public datasheet (2020 edition) and product page; the 2022 edition quoted above is sent by ADD GRUP on request
export const DATASHEET_URL = 'https://addgrup.com/wp-content/uploads/2020/10/AD11A_DC_DS-en-N.186_cor.pdf';
export const MAKER_URL = 'https://addgrup.com/products/product-single-phase-meter-2/';

export const SOURCE: T3 = [
  'Specifications: ADD GRUP datasheet AD11A.1-14-1 (2022). Exterior, faceplate and printed marks follow the datasheet and product photos. The board layout is representative: the maker does not publish it. The linked PDF is the maker’s public 2020 edition; a few values differ in the 2022 edition used here.',
  'Specificații: fișa tehnică ADD GRUP AD11A.1-14-1 (2022). Exteriorul, fața și inscripțiile urmează fișa tehnică și fotografiile produsului. Aranjarea plăcii este orientativă: producătorul nu o publică. PDF-ul din link este ediția publică din 2020 a producătorului; câteva valori diferă față de ediția din 2022 folosită aici.',
  'Характеристики: паспорт ADD GRUP AD11A.1-14-1 (2022). Корпус, лицевая панель и маркировка соответствуют паспорту и фото изделия. Расположение элементов на плате условное: производитель его не публикует. PDF по ссылке — публичная редакция производителя 2020 года; несколько значений отличаются от редакции 2022 года, использованной здесь.',
];

export interface PartInfo { id: PartId; name: T3; role: T3; real: boolean } // real = the look is from photos; false = the datasheet lists the part, its place on the board is representative
export const PARTS: PartInfo[] = [
  { id: 'plate', real: true, name: ['Faceplate', 'Fața contorului', 'Лицевая панель'], role: ['Printed logos, ratings, certification marks and the wiring diagram', 'Sigle, valori nominale, marcaje de certificare și schema de conectare', 'Логотипы, номиналы, знаки сертификации и схема подключения'] },
  { id: 'port', real: true, name: ['Optical port', 'Port optic', 'Оптический порт'], role: ['IEC 62056-21. The steel ring holds a technician’s probe. Where the attack starts', 'IEC 62056-21. Inelul de oțel ține sonda tehnicianului. Aici începe atacul', 'IEC 62056-21. Стальное кольцо держит зонд техника. Здесь начинается атака'] },
  { id: 'lcd', real: true, name: ['Display', 'Afișaj', 'Дисплей'], role: ['8-digit LCD with the indicator symbols from the datasheet', 'LCD cu 8 cifre și simbolurile indicatoare din fișa tehnică', '8-разрядный ЖК с индикаторами из паспорта'] },
  { id: 'button', real: true, name: ['Push button', 'Buton', 'Кнопка'], role: ['Scrolls the screens, or switches the relay by hand', 'Derulează ecranele sau comută releul manual', 'Листает экраны или вручную переключает реле'] },
  { id: 'terminals', real: true, name: ['Terminal block', 'Bloc de borne', 'Клеммная колодка'], role: ['Four clamps 1, 3, 4, 6 (line in/out, neutral in/out), DIN 43857', 'Patru cleme 1, 3, 4, 6 (fază intrare/ieșire, nul intrare/ieșire), DIN 43857', 'Четыре зажима 1, 3, 4, 6 (фаза вход/выход, нейтраль вход/выход), DIN 43857'] },
  { id: 'rs485', real: true, name: ['RS-485 port', 'Port RS-485', 'Порт RS-485'], role: ['Mini-USB and WAGO terminals under the terminal cover, for an extension module', 'Mini-USB și borne WAGO sub capacul bornelor, pentru un modul de extensie', 'Mini-USB и клеммы WAGO под клеммной крышкой, для модуля расширения'] },
  { id: 'relay', real: false, name: ['Relay', 'Releu', 'Реле'], role: ['80 A relay that can cut the customer off, by command or by button', 'Releu de 80 A care poate deconecta consumatorul, la comandă sau la buton', 'Реле на 80 А, способное отключить потребителя по команде или кнопкой'] },
  { id: 'shunt', real: false, name: ['Shunt (phase)', 'Șunt (fază)', 'Шунт (фаза)'], role: ['Measures the phase current as a tiny voltage drop', 'Măsoară curentul de fază ca o mică cădere de tensiune', 'Измеряет ток фазы по малому падению напряжения'] },
  { id: 'ct', real: false, name: ['Current transformer (neutral)', 'Transformator de curent (nul)', 'Трансформатор тока (нейтраль)'], role: ['Measures the neutral; a difference to the shunt means a bypass', 'Măsoară nulul; o diferență față de șunt înseamnă ocolire', 'Измеряет нейтраль; разница с шунтом означает обход'] },
  { id: 'afe', real: false, name: ['Metering chip', 'Cip de măsurare', 'Измерительный чип'], role: ['Turns the shunt and transformer signals into energy readings', 'Transformă semnalele șuntului și transformatorului în citiri de energie', 'Превращает сигналы шунта и трансформатора в показания энергии'] },
  { id: 'mcu', real: false, name: ['Microcontroller', 'Microcontroler', 'Микроконтроллер'], role: ['Runs the DLMS/COSEM stack, tariffs, logs and the display', 'Rulează stiva DLMS/COSEM, tarifele, jurnalele și afișajul', 'Выполняет стек DLMS/COSEM, тарифы, журналы и дисплей'] },
  { id: 'key', real: false, name: ['Key storage', 'Memorie chei', 'Хранилище ключей'], role: ['Holds the AES-GCM-128 keys. What the attacker steals', 'Păstrează cheile AES-GCM-128. Ce fură atacatorul', 'Хранит ключи AES-GCM-128. Это крадёт атакующий'] },
  { id: 'plc', real: false, name: ['PLC modem', 'Modem PLC', 'PLC-модем'], role: ['Talks to the concentrator over the mains wiring (PRIME 1.4 or G3). The way the stolen key spreads', 'Vorbește cu concentratorul prin rețeaua electrică (PRIME 1.4 sau G3). Calea prin care se răspândește cheia furată', 'Общается с концентратором по силовой сети (PRIME 1.4 или G3). Путь распространения украденного ключа'] },
  { id: 'battery', real: false, name: ['Backup battery', 'Baterie de rezervă', 'Резервная батарея'], role: ['Keeps the clock and tamper sensors alive in a blackout, 20 years or more', 'Ține ceasul și senzorii de fraudă activi la pană de curent, 20 de ani sau mai mult', 'Питает часы и датчики вмешательства при отключении, 20 лет и более'] },
  { id: 'hall', real: false, name: ['Magnetic sensor', 'Senzor magnetic', 'Магнитный датчик'], role: ['Hall sensor: flags a strong magnet held against the meter', 'Senzor Hall: semnalează un magnet puternic lipit de contor', 'Датчик Холла: сигнализирует о сильном магните у счётчика'] },
  { id: 'board', real: false, name: ['Board underside', 'Spatele plăcii', 'Обратная сторона платы'], role: ['The bottom copper layer: ground pour, traces, vias and the solder joints of the through-hole parts', 'Stratul de cupru de jos: planul de masă, trasee, viasuri și lipiturile pieselor cu terminale prin placă', 'Нижний слой меди: земляной полигон, дорожки, переходные отверстия и пайка выводных деталей'] },
];

// ---- the lighter reading of the same data: key facts, one short list per part, and the labels around them
type Row = [T3 | string, T3 | string];
export const FACTS: { label: T3; value: string }[] = [
  { label: ['Voltage', 'Tensiune', 'Напряжение'], value: '230 V' },
  { label: ['Current', 'Curent', 'Ток'], value: '5(80) A' },
  { label: ['Accuracy', 'Precizie', 'Точность'], value: 'B (1)' },
  { label: ['Power-line comms', 'Comunicație PLC', 'Связь по сети'], value: 'PRIME 1.4' },
  { label: ['Protection', 'Protecție', 'Защита'], value: 'IP54' },
  { label: ['Lifetime', 'Durată de viață', 'Срок службы'], value: '20 y' },
];

export const TXT: Record<'overview' | 'facts' | 'back' | 'outside' | 'inside' | 'full' | 'partSpecs' | 'target' | 'fromPhotos' | 'representative', T3> = {
  overview: ['Overview', 'Privire de ansamblu', 'Обзор'],
  facts: ['Key facts', 'Date esențiale', 'Главное'],
  back: ['All parts', 'Toate piesele', 'Все детали'],
  outside: ['Outside · from photos', 'Pe exterior · din fotografii', 'Снаружи · по фото'],
  inside: ['Inside · placement representative', 'În interior · poziție orientativă', 'Внутри · расположение условное'],
  full: ['Full specifications', 'Specificații complete', 'Полные характеристики'],
  partSpecs: ['What the datasheet says about it', 'Ce spune fișa tehnică despre ea', 'Что сказано в паспорте'],
  target: ['Attack target', 'Țintă a atacului', 'Цель атаки'],
  fromPhotos: ['From photos', 'Din fotografii', 'По фото'],
  representative: ['Placement representative', 'Poziție orientativă', 'Расположение условное'],
};

export const PART_SPECS: Record<PartId, Row[]> = {
  plate: [
    [['Rating', 'Valori nominale', 'Номиналы'], '0.25–5(80) A · 230 V · 50 Hz'],
    [['Pulse constants', 'Constante de impulsuri', 'Постоянные'], '1000 imp/kWh · 1000 imp/kvarh'],
    [['Accuracy', 'Precizie', 'Точность'], ['Active class B (1), reactive class 2', 'Activă clasa B (1), reactivă clasa 2', 'Активная класс B (1), реактивная класс 2']],
    [['Marks', 'Marcaje', 'Знаки'], ['CE and the M20 2290 metrology mark', 'CE și marcajul metrologic M20 2290', 'CE и метрологический знак M20 2290']],
  ],
  port: [
    [['Standard', 'Standard', 'Стандарт'], 'IEC 62056-21'],
    [['Speed', 'Viteză', 'Скорость'], ['Up to 38 400 bps', 'Până la 38 400 bps', 'До 38 400 бит/с']],
    [['Login', 'Autentificare', 'Вход'], ['Password; can block after failed attempts', 'Parolă; poate bloca după încercări eșuate', 'Пароль; может блокировать после неудачных попыток']],
    [['Used for', 'Folosit pentru', 'Назначение'], ['Local reading, setup and firmware update by a technician', 'Citire locală, configurare și actualizare firmware de către tehnician', 'Локальное считывание, настройка и обновление прошивки техником']],
    [['In this simulation', 'În această simulare', 'В этой симуляции'], ['The factory password was never changed', 'Parola din fabrică nu a fost schimbată', 'Заводской пароль не меняли']],
  ],
  lcd: [
    [['Digits', 'Cifre', 'Разряды'], ['8, configurable decimal places, OBIS codes', '8, zecimale configurabile, coduri OBIS', '8, настраиваемые десятичные знаки, коды OBIS']],
    [['Shows', 'Afișează', 'Показывает'], ['Energy, tariff, relay state, cover and terminal-cover state, battery, errors', 'Energie, tarif, starea releului, a capacelor, baterie, erori', 'Энергию, тариф, состояние реле, крышек, батарею, ошибки']],
    [['Screens', 'Ecrane', 'Экраны'], ['Manual or automatic scrolling, service and customer lists', 'Derulare manuală sau automată, liste de serviciu și pentru client', 'Ручная или автоматическая прокрутка, служебные и клиентские списки']],
    [['Backlight', 'Iluminare', 'Подсветка'], ['Configurable', 'Configurabilă', 'Настраиваемая']],
  ],
  button: [
    [['Does', 'Face', 'Делает'], ['Scrolls screens, switches the relay by hand, wakes the display when the power is off', 'Derulează ecranele, comută releul manual, trezește afișajul la pană de curent', 'Листает экраны, вручную переключает реле, включает дисплей при отключении питания']],
  ],
  terminals: [
    [['Standard', 'Standard', 'Стандарт'], 'DIN 43857'],
    [['Clamps', 'Cleme', 'Зажимы'], ['4 poles: 1, 3, 4, 6 (line in/out, neutral in/out)', '4 poli: 1, 3, 4, 6 (fază intrare/ieșire, nul intrare/ieșire)', '4 полюса: 1, 3, 4, 6 (фаза вход/выход, нейтраль вход/выход)']],
    [['Conductors', 'Conductoare', 'Провода'], ['Up to 8 mm', 'Până la 8 mm', 'До 8 мм']],
    [['Spacing', 'Distanțe', 'Шаг'], '18 / 20.5 / 18 mm'],
    [['Protection', 'Protecție', 'Защита'], ['Terminal-cover sensor and protective seals', 'Senzor al capacului bornelor și sigilii de protecție', 'Датчик клеммной крышки и пломбы']],
  ],
  rs485: [
    [['Speed', 'Viteză', 'Скорость'], ['Up to 19 200 bps', 'Până la 19 200 bps', 'До 19 200 бит/с']],
    [['Connectors', 'Conectori', 'Разъёмы'], ['Mini-USB socket and WAGO terminals', 'Soclu mini-USB și borne WAGO', 'Разъём mini-USB и клеммы WAGO']],
    [['Use', 'Utilizare', 'Применение'], ['Links an extension module and powers it', 'Leagă un modul de extensie și îl alimentează', 'Подключает модуль расширения и питает его']],
  ],
  relay: [
    [['Rating', 'Capacitate', 'Номинал'], '80 A'],
    [['Control', 'Comandă', 'Управление'], ['Remote command, local condition or the push button', 'Comandă la distanță, condiție locală sau buton', 'Команда по сети, локальное условие или кнопка']],
    [['Logging', 'Înregistrare', 'Журнал'], ['State shown on the display; every switching is logged', 'Starea apare pe afișaj; fiecare comutare este înregistrată', 'Состояние на дисплее; каждое переключение журналируется']],
  ],
  shunt: [
    [['Place', 'Loc', 'Место'], ['In the phase circuit', 'În circuitul de fază', 'В цепи фазы']],
    [['Range', 'Domeniu', 'Диапазон'], 'Imin 0.05 Iref · Imax 80 A'],
    [['Own consumption', 'Consum propriu', 'Собственное потребление'], ['Current circuit 1 VA', 'Circuit de curent 1 VA', 'Цепь тока 1 ВА']],
    [['Tamper role', 'Rol antifraudă', 'Роль защиты'], ['Compared with the neutral: a difference means a bypass', 'Comparat cu nulul: o diferență înseamnă ocolire', 'Сравнивается с нейтралью: разница означает обход']],
  ],
  ct: [
    [['Place', 'Loc', 'Место'], ['In the neutral', 'În nul', 'В нейтрали']],
    [['Role', 'Rol', 'Роль'], ['Measures the neutral current to find a difference with the phase', 'Măsoară curentul din nul ca să găsească diferența față de fază', 'Измеряет ток нейтрали, чтобы найти разницу с фазой']],
    [['Event', 'Eveniment', 'Событие'], ['Differential current is time-stamped and logged', 'Curentul diferențial se înregistrează cu marcă de timp', 'Дифференциальный ток журналируется с меткой времени']],
  ],
  afe: [
    [['Energy', 'Energie', 'Энергия'], ['Active class B (1), reactive class 2, four quadrants', 'Activă clasa B (1), reactivă clasa 2, patru cadrane', 'Активная класс B (1), реактивная класс 2, четыре квадранта']],
    [['Starting current', 'Curent de pornire', 'Ток чувствительности'], '0.004 Iref'],
    [['Also', 'De asemenea', 'Также'], ['Voltage, current, THD, sags, swells, outages, frequency', 'Tensiune, curent, THD, goluri, creșteri, întreruperi, frecvență', 'Напряжение, ток, THD, провалы, всплески, перерывы, частота']],
  ],
  mcu: [
    [['Runs', 'Rulează', 'Выполняет'], ['The DLMS/COSEM stack, tariffs, profiles, event logs and the display', 'Stiva DLMS/COSEM, tarifele, profilele, jurnalele și afișajul', 'Стек DLMS/COSEM, тарифы, профили, журналы и дисплей']],
    [['Tariffs', 'Tarife', 'Тарифы'], ['Up to 6, with 12 changeovers a day', 'Până la 6, cu 12 comutări pe zi', 'До 6, с 12 переключениями в сутки']],
    [['Clock', 'Ceas', 'Часы'], ['32 kHz quartz, ≤ 0.5 s a day', 'Cuarț 32 kHz, ≤ 0,5 s pe zi', 'Кварц 32 кГц, ≤ 0,5 с в сутки']],
    [['Firmware', 'Firmware', 'Прошивка'], ['Protected; updated remotely or by the optical port', 'Protejat; se actualizează la distanță sau prin portul optic', 'Защищена; обновляется удалённо или через оптопорт']],
  ],
  key: [
    [['Encryption', 'Criptare', 'Шифрование'], 'AES-GCM-128'],
    [['Access', 'Acces', 'Доступ'], ['Rights per role, assigned from the head-end system', 'Drepturi pe roluri, atribuite din sistemul central', 'Права по ролям, назначаются из центральной системы']],
    [['Logging', 'Înregistrare', 'Журнал'], ['Security events are logged', 'Evenimentele de securitate se înregistrează', 'События безопасности журналируются']],
    [['Why it matters', 'De ce contează', 'Почему важно'], ['Whoever holds the key can sign false readings that look genuine', 'Cine are cheia poate semna citiri false care par autentice', 'Кто владеет ключом, может подписывать ложные показания, выглядящие подлинными']],
  ],
  plc: [
    [['Standards', 'Standarde', 'Стандарты'], ['PRIME 1.3.6 / 1.4 (G.9904) or G3-PLC (G.9903), set by the firmware', 'PRIME 1.3.6 / 1.4 (G.9904) sau G3-PLC (G.9903), stabilit de firmware', 'PRIME 1.3.6 / 1.4 (G.9904) или G3-PLC (G.9903), задаётся прошивкой']],
    [['Bands', 'Benzi', 'Диапазоны'], 'CENELEC A (3–95 kHz) · FCC (154–487 kHz)'],
    [['Speed', 'Viteză', 'Скорость'], ['PRIME 1.4: 5.4–64.3 kbps per channel', 'PRIME 1.4: 5,4–64,3 kbps pe canal', 'PRIME 1.4: 5,4–64,3 кбит/с на канал']],
    [['The pilot', 'Pilotul', 'Пилот'], ['The tender asks for PRIME 1.4 meters and concentrators', 'Licitația cere contoare și concentratoare PRIME 1.4', 'Тендер требует счётчики и концентраторы PRIME 1.4']],
  ],
  battery: [
    [['Role', 'Rol', 'Роль'], ['Keeps the clock and the tamper sensors alive when the mains is off', 'Ține ceasul și senzorii antifraudă activi când nu e curent', 'Питает часы и датчики вмешательства при отсутствии сети']],
    [['Lifetime', 'Durată de viață', 'Срок службы'], ['20 years or more', '20 de ani sau mai mult', '20 лет и более']],
  ],
  hall: [
    [['Detects', 'Detectează', 'Обнаруживает'], ['A strong external magnet held against the meter', 'Un magnet extern puternic lipit de contor', 'Сильный внешний магнит у счётчика']],
    [['Event', 'Eveniment', 'Событие'], ['Time-stamped and logged', 'Înregistrat cu marcă de timp', 'Журналируется с меткой времени']],
    [['Related', 'Înrudite', 'Связанное'], ['Separate sensors watch the meter cover and the terminal cover', 'Senzori separați supraveghează capacul contorului și al bornelor', 'Отдельные датчики следят за крышкой счётчика и клеммной крышкой']],
  ],
  board: [
    [['Layers', 'Straturi', 'Слои'], ['Two copper layers shown, joined by vias; the parts sit on top', 'Două straturi de cupru, legate prin viasuri; piesele stau deasupra', 'Показаны два слоя меди, соединённые переходными отверстиями; детали сверху']],
    [['Mains path', 'Calea rețelei', 'Силовая цепь'], ['Left bare and tinned, so the copper carries 80 A', 'Lăsată neacoperită și cositorită, ca cuprul să ducă 80 A', 'Оставлена открытой и лужёной, чтобы медь выдерживала 80 А']],
    [['Layout', 'Amplasare', 'Разводка'], ['Illustrative; ADDAX does not publish the real board', 'Orientativă; ADDAX nu publică placa reală', 'Условная; ADDAX не публикует реальную плату']],
  ],
};
