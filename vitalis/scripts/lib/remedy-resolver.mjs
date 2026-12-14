import fs from 'node:fs';
import zlib from 'node:zlib';
import path from 'node:path';

const HTML_ENTITIES = {
  amp: '&',
  lt: '<',
  gt: '>',
  quot: '"',
  apos: "'",
  nbsp: ' ',
  ndash: '–',
  mdash: '—',
  lsquo: '‘',
  rsquo: '’',
  ldquo: '“',
  rdquo: '”',
  hellip: '…',
  aelig: 'æ',
  AElig: 'Æ',
  oelig: 'œ',
  OElig: 'Œ',
  eacute: 'é',
  egrave: 'è',
  ecirc: 'ê',
  euml: 'ë',
  aacute: 'á',
  agrave: 'à',
  acirc: 'â',
  auml: 'ä',
  iuml: 'ï',
  icirc: 'î',
  oacute: 'ó',
  ocirc: 'ô',
  ouml: 'ö',
  uacute: 'ú',
  ucirc: 'û',
  uuml: 'ü',
  ccedil: 'ç',
  deg: '°',
  reg: '®',
  copy: '©',
  sect: '§',
  para: '¶',
};

export function decodeHtmlEntities(input) {
  return String(input || '')
    .replace(/&#(\d+);/g, (_, n) => {
      const code = Number(n);
      if (code === 9472) return ' — ';
      return Number.isFinite(code) ? String.fromCodePoint(code) : _;
    })
    .replace(/&#x([0-9a-f]+);/gi, (_, hex) => String.fromCodePoint(parseInt(hex, 16)))
    .replace(/&([a-zA-Z]+);/g, (m, name) => (name in HTML_ENTITIES ? HTML_ENTITIES[name] : m));
}

export function stripHtmlToText(html) {
  return decodeHtmlEntities(
    String(html || '')
      .replace(/<(br|\/p|\/div|\/li|\/tr|\/h[1-6]|\/blockquote)[^>]*>/gi, '\n')
      .replace(/<[^>]+>/g, ' ')
  )
    .replace(/\r/g, '')
    .replace(/[ \t]+/g, ' ')
    .replace(/\n[ \t]+/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

export function normRemedyKey(s) {
  return decodeHtmlEntities(String(s || ''))
    .toLowerCase()
    .replace(/œ/g, 'oe')
    .replace(/æ/g, 'ae')
    .replace(/ï/g, 'i')
    .replace(/ä/g, 'a')
    .replace(/ö/g, 'o')
    .replace(/ü/g, 'u')
    .replace(/\([^)]*\)/g, ' ')
    .replace(/\[[^\]]*\]/g, ' ')
    .replace(/\s+-\s+.*$/, '')
    .replace(/\bsulfur/g, 'sulphur')
    .replace(/\bnatrium\b/g, 'natrum')
    .replace(/\bkalium\b/g, 'kali')
    .replace(/\bmagnesium\b/g, 'magnesia')
    .replace(/\baluminum\b/g, 'alumina')
    .replace(/\bthuya\b/g, 'thuja')
    .replace(/\bmelifica\b/g, 'mellifica')
    .replace(/\bactea\b/g, 'actaea')
    .replace(/\bnitricum acidum\b/g, 'nitri acidum')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

// Well-known historical/abbreviated spellings across Boger, Boericke, Hahnemann, Clarke, Hering, Farrington
const CLASSICAL_ABBREV_ALIASES = {
  // Boger / Boericke compact abbrevs -> OOREP canonical abbrev
  'aco': 'Acon.',
  'abro': 'Abrot.',
  'aesc': 'Aesc.',
  'aeth': 'Aeth.',
  'al': 'All-c.',
  'alm': 'Alum.',
  'ambr': 'Ambr.',
  'am-c': 'Am-c.',
  'am c': 'Am-c.',
  'am-m': 'Am-m.',
  'am m': 'Am-m.',
  'anac': 'Anac.',
  'ant-c': 'Ant-c.',
  'ant c': 'Ant-c.',
  'ant-t': 'Ant-t.',
  'ant t': 'Ant-t.',
  'arg-m': 'Arg.',
  'arg': 'Arg.',
  'arg-n': 'Arg-n.',
  'arg n': 'Arg-n.',
  'arn': 'Arn.',
  'ars': 'Ars.',
  'ars-i': 'Ars-i.',
  'asaf': 'Asaf.',
  'aur': 'Aur.',
  'aur-m': 'Aur-m.',
  'bapt': 'Bapt.',
  'bar-c': 'Bar-c.',
  'bar c': 'Bar-c.',
  'bar-m': 'Bar-m.',
  'bell': 'Bell.',
  'berb': 'Berb.',
  'bor': 'Bor.',
  'borx': 'Bor.',
  'bov': 'Bov.',
  'bro': 'Brom.',
  'brom': 'Brom.',
  'bry': 'Bry.',
  'cact': 'Cact.',
  'calad': 'Calad.',
  'calc-c': 'Calc.',
  'calc c': 'Calc.',
  'calc-p': 'Calc-p.',
  'calc p': 'Calc-p.',
  'calc-s': 'Calc-s.',
  'calc s': 'Calc-s.',
  'calc-f': 'Calc-f.',
  'calc f': 'Calc-f.',
  'camph': 'Camph.',
  'can-i': 'Cann-i.',
  'can ind': 'Cann-i.',
  'can-s': 'Cann-s.',
  'cannab s': 'Cann-s.',
  'canth': 'Canth.',
  'caps': 'Caps.',
  'carb-a': 'Carb-an.',
  'carb a': 'Carb-an.',
  'carb-v': 'Carb-v.',
  'carb v': 'Carb-v.',
  'caul': 'Caul.',
  'caust': 'Caust.',
  'cham': 'Cham.',
  'chel': 'Chel.',
  'chi': 'Chin.',
  'chin': 'Chin.',
  'chin-s': 'Chin-s.',
  'cic': 'Cic.',
  'cimic': 'Cimic.',
  'cina': 'Cina',
  'clem': 'Clem.',
  'coc-c': 'Coc-c.',
  'cocc': 'Cocc.',
  'coff': 'Coff.',
  'colch': 'Colch.',
  'coloc': 'Coloc.',
  'con': 'Con.',
  'conium': 'Con.',
  'croc': 'Croc.',
  'crot-c': 'Crot-c.',
  'crot casc': 'Crot-c.',
  'crot-h': 'Crot-h.',
  'crot-t': 'Crot-t.',
  'cup': 'Cupr.',
  'cupr': 'Cupr.',
  'cupr m': 'Cupr.',
  'cyc': 'Cycl.',
  'dig': 'Dig.',
  'dros': 'Dros.',
  'dulc': 'Dulc.',
  'eup-p': 'Eup-per.',
  'euphr': 'Euphr.',
  'ferr': 'Ferr.',
  'ferr m': 'Ferr.',
  'fl-ac': 'Fl-ac.',
  'fluoric ac': 'Fl-ac.',
  'gels': 'Gels.',
  'glo': 'Glon.',
  'glon': 'Glon.',
  'grap': 'Graph.',
  'graph': 'Graph.',
  'guai': 'Guai.',
  'gua': 'Guai.',
  'hell': 'Hell.',
  'helleb': 'Hell.',
  'hep': 'Hep.',
  'hydr': 'Hydr.',
  'hyo': 'Hyos.',
  'hyos': 'Hyos.',
  'ign': 'Ign.',
  'iod': 'Iod.',
  'ip': 'Ip.',
  'kali-bi': 'Kali-bi.',
  'kali bi': 'Kali-bi.',
  'k-bi': 'Kali-bi.',
  'kali-br': 'Kali-br.',
  'kali br': 'Kali-br.',
  'kali-c': 'Kali-c.',
  'kali c': 'Kali-c.',
  'k-c': 'Kali-c.',
  'kali-i': 'Kali-i.',
  'kali i': 'Kali-i.',
  'kali-m': 'Kali-m.',
  'kali m': 'Kali-m.',
  'kali-n': 'Kali-n.',
  'nitrum': 'Kali-n.',
  'kali-p': 'Kali-p.',
  'kali p': 'Kali-p.',
  'kali-s': 'Kali-s.',
  'kali s': 'Kali-s.',
  'kre': 'Kreos.',
  'kreo': 'Kreos.',
  'lach': 'Lach.',
  'led': 'Led.',
  'lil-t': 'Lil-t.',
  'lil t': 'Lil-t.',
  'lyc': 'Lyc.',
  'mag-c': 'Mag-c.',
  'mag c': 'Mag-c.',
  'mag-m': 'Mag-m.',
  'mag m': 'Mag-m.',
  'mag-p': 'Mag-p.',
  'mag p': 'Mag-p.',
  'mang': 'Mang.',
  'merc': 'Merc.',
  'merc-c': 'Merc-c.',
  'merc c': 'Merc-c.',
  'merc-d': 'Merc-d.',
  'merc d': 'Merc-d.',
  'merc-i-f': 'Merc-i-f.',
  'merc-i-r': 'Merc-i-r.',
  'mez': 'Mez.',
  'mill': 'Mill.',
  'mosch': 'Mosch.',
  'mur-ac': 'Mur-ac.',
  'mur ac': 'Mur-ac.',
  'naja': 'Naja',
  'nat-a': 'Nat-ar.',
  'nat-c': 'Nat-c.',
  'nat c': 'Nat-c.',
  'nat-m': 'Nat-m.',
  'nat m': 'Nat-m.',
  'nat-p': 'Nat-p.',
  'nat p': 'Nat-p.',
  'nat-s': 'Nat-s.',
  'nat s': 'Nat-s.',
  'nit-ac': 'Nit-ac.',
  'nit ac': 'Nit-ac.',
  'nux-m': 'Nux-m.',
  'nux m': 'Nux-m.',
  'nux-v': 'Nux-v.',
  'nux v': 'Nux-v.',
  'olnd': 'Olnd.',
  'oleander': 'Olnd.',
  'op': 'Op.',
  'petr': 'Petr.',
  'pho': 'Phos.',
  'phos': 'Phos.',
  'pho-ac': 'Ph-ac.',
  'phos ac': 'Ph-ac.',
  'ph-ac': 'Ph-ac.',
  'phyt': 'Phyt.',
  'pic-ac': 'Pic-ac.',
  'picr ac': 'Pic-ac.',
  'plat': 'Plat.',
  'plb': 'Plb.',
  'pod': 'Podo.',
  'podo': 'Podo.',
  'psor': 'Psor.',
  'pul': 'Puls.',
  'puls': 'Puls.',
  'pyrog': 'Pyrog.',
  'ran-b': 'Ran-b.',
  'ran b': 'Ran-b.',
  'rheum': 'Rheum',
  'rhod': 'Rhod.',
  'rhus-t': 'Rhus-t.',
  'rhus t': 'Rhus-t.',
  'rhus': 'Rhus-t.',
  'rumx': 'Rumx.',
  'ruta': 'Ruta',
  'sabad': 'Sabad.',
  'sabal': 'Sabal',
  'sab': 'Sabin.',
  'sabi': 'Sabin.',
  'sabin': 'Sabin.',
  'samb': 'Samb.',
  'sang': 'Sang.',
  'sars': 'Sars.',
  'scil': 'Squil.',
  'scilla': 'Squil.',
  'sec': 'Sec.',
  'sel': 'Sel.',
  'seneg': 'Seneg.',
  'sep': 'Sep.',
  'sil': 'Sil.',
  'spig': 'Spig.',
  'spo': 'Spong.',
  'spong': 'Spong.',
  'sq': 'Squil.',
  'stan': 'Stann.',
  'stann': 'Stann.',
  'staph': 'Staph.',
  'staphisagria': 'Staph.',
  'stram': 'Stram.',
  'stront': 'Stront-c.',
  'stry': 'Strych.',
  'sul': 'Sulph.',
  'sulph': 'Sulph.',
  'sul-ac': 'Sul-ac.',
  'sulph-ac': 'Sul-ac.',
  'sulph ac': 'Sul-ac.',
  'tab': 'Tab.',
  'tarax': 'Tarax.',
  'tarent': 'Tarent.',
  'tar h': 'Tarent.',
  'teucr': 'Teucr.',
  'marum': 'Teucr.',
  'thu': 'Thuj.',
  'thuj': 'Thuj.',
  'thuja': 'Thuj.',
  'tub': 'Tub.',
  'val': 'Valer.',
  'valer': 'Valer.',
  'ver-a': 'Verat.',
  'verat': 'Verat.',
  'ver a': 'Verat.',
  'verat a': 'Verat.',
  'ver-v': 'Verat-v.',
  'verat v': 'Verat-v.',
  'verb': 'Verb.',
  'viola-o': 'Viol-o.',
  'viola-t': 'Viol-t.',
  'zin': 'Zinc.',
  'zinc': 'Zinc.',
  'zinc m': 'Zinc.',
  'zinc p': 'Zinc-p.',
  'zinc picr': 'Zinc-pic.',
  // Kent Repertory Front-Matter verified short-form aliases
  'ant-a': 'Ant-ar.',
  'ant-chl': 'Ant-m.',
  'ant-ox': 'Ant-o.',
  'alst': 'Alst-c.',
  'alum-m': 'Alum-met.',
  'arg-mur': 'Arg-m.',
  'arg-c': 'Arg-cy.',
  'amyg': 'Amyg-am.',
  'arundd': 'Arund-d.',
  'cadm': 'Cadm-s.',
  'aur-a': 'Aur-ar.',
  'calc-ac': 'Calc-acet.',
  'bals': 'Bals-p.',
  'bar-ac': 'Bar-acet.',
  'calt': 'Calth.',
  'carb-h': 'Carbn-h.',
  'blat': 'Blatta-a.',
  'carb-o': 'Carbn-o.',
  'carb-s': 'Carbn-s.',
  'cardb': 'Card-b.',
  'cardm': 'Card-m.',
  'both': 'Both-l.',
  'cast-v': 'Casta-v.',
  'cet': 'Cetr.',
  'chen-an': 'Chen-a.',
  'chr-ox': 'Chr-o.',
  'cinch-b': 'Chin-b.',
  'cocain-m': 'Cocain.',
  'cocc-s': 'Cocci-s.',
  'cond': 'Cund.',
  'conv-d': 'Convo-d.',
  'chin-a': 'Chin-ar.',
  'cupr-ac': 'Cupr-acet.',
  'frag-v': 'Frag.',
  'gland': 'Hippoz.',
  'guar': 'Paull-s.',
  'helod': 'Helo.',
  'ill': 'Anis.',
  'ing': 'Ingluv.',
  'ir-fl': 'Iris-fl.',
  'ir-foe': 'Iris-foe.',
  'ir-fœ': 'Iris-foe.',
  'ir-g': 'Iris-g.',
  'iridium': 'Irid.',
  'juni': 'Juni-v.',
  'kali-a': 'Kali-acet.',
  'kali-fer': 'Kali-fcy.',
  'lact-ac': 'Lac-ac.',
  'lappa-a': 'Lappa',
  'lappa-m': 'Lappa',
  'mag-arct': 'M-arct.',
  'mag-aust': 'M-aust.',
  'mag-p-a': 'M-art.',
  'ment': 'Menth.',
  'merc-ac': 'Merc-acet.',
  'merc-p-r': 'Merc-pr-r.',
  'merc-sul': 'Merc-s.',
  'myrt': 'Myrt-c.',
  'naph': 'Naphtin.',
  'nat-ac': 'Nat-acet.',
  'nat-h': 'Nat-hchls.',
  'nux-j': 'Jug-r.',
  'paull': 'Paull-p.',
  'phase': 'Phaseol.',
  'polyg-h': 'Polyg.',
  'pop-t': 'Pop.',
  'poth': 'Ictod.',
  'prun-s': 'Prun.',
  'rad': 'Rad-br.',
  'sacc': 'Sac-alb.',
  'sal-n': 'Salx-n.',
  'sang-n': 'Sanguin-n.',
  'sol-o': 'Sol-ol.',
  'sol-t-ae': 'Sol-t-ae.',
  'sol-t-æ': 'Sol-t-ae.',
  'tann': 'Tan-ac.',
  'uran': 'Uran-n.',
  'zinc-ac': 'Zinc-acet.',
};

const FULL_NAME_ALIASES = {
  'aconitum napellus': 'Acon.',
  'aconitum': 'Acon.',
  'actaea racemosa': 'Cimic.',
  'actea racemosa': 'Cimic.',
  'cimicifuga racemosa': 'Cimic.',
  'aethusa cynapium': 'Aeth.',
  'agaricus muscarius': 'Agar.',
  'aloe socotrina': 'Aloe',
  'alumina': 'Alum.',
  'ammonium carbonicum': 'Am-c.',
  'ammonium muriaticum': 'Am-m.',
  'anacardium orientale': 'Anac.',
  'antimonium crudum': 'Ant-c.',
  'antimonium tartaricum': 'Ant-t.',
  'apis mellifica': 'Apis',
  'argentum metallicum': 'Arg.',
  'argentum nitricum': 'Arg-n.',
  'arnica montana': 'Arn.',
  'arsenicum album': 'Ars.',
  'aurum metallicum': 'Aur.',
  'aurum': 'Aur.',
  'aurum muriaticum': 'Aur-m.',
  'baptisia tinctoria': 'Bapt.',
  'baryta carbonica': 'Bar-c.',
  'belladonna': 'Bell.',
  'borax veneta': 'Bor.',
  'borax venata': 'Bor.',
  'bryonia alba': 'Bry.',
  'bryonia': 'Bry.',
  'calcarea carbonica': 'Calc.',
  'calcarea ostrearum': 'Calc.',
  'calcarea phosphorica': 'Calc-p.',
  'calcarea fluorica': 'Calc-f.',
  'camphora': 'Camph.',
  'cannabis indica': 'Cann-i.',
  'cannabis sativa': 'Cann-s.',
  'cantharis': 'Canth.',
  'carbo animalis': 'Carb-an.',
  'carbo vegetabilis': 'Carb-v.',
  'causticum': 'Caust.',
  'chamomilla': 'Cham.',
  'chelidonium majus': 'Chel.',
  'china officinalis': 'Chin.',
  'cinchona': 'Chin.',
  'cicuta virosa': 'Cic.',
  'clematis erecta': 'Clem.',
  'cocculus indicus': 'Cocc.',
  'coffea cruda': 'Coff.',
  'colchicum autumnale': 'Colch.',
  'colocynthis': 'Coloc.',
  'conium maculatum': 'Con.',
  'cuprum metallicum': 'Cupr.',
  'cuprum': 'Cupr.',
  'digitalis purpurea': 'Dig.',
  'drosera rotundifolia': 'Dros.',
  'dulcamara': 'Dulc.',
  'eupatorium perfoliatum': 'Eup-per.',
  'euphrasia officinalis': 'Euphr.',
  'ferrum metallicum': 'Ferr.',
  'ferrum': 'Ferr.',
  'fluoricum acidum': 'Fl-ac.',
  'gelsemium sempervirens': 'Gels.',
  'glonoinum': 'Glon.',
  'graphites': 'Graph.',
  'guaiacum': 'Guai.',
  'guajacum': 'Guai.',
  'helleborus niger': 'Hell.',
  'hepar sulphuris calcareum': 'Hep.',
  'hepar sulphuris': 'Hep.',
  'hyoscyamus niger': 'Hyos.',
  'ignatia amara': 'Ign.',
  'ignatia': 'Ign.',
  'iodum': 'Iod.',
  'iodium': 'Iod.',
  'ipecacuanha': 'Ip.',
  'kali bichromicum': 'Kali-bi.',
  'kali bromatum': 'Kali-br.',
  'kali carbonicum': 'Kali-c.',
  'kali iodatum': 'Kali-i.',
  'kali phosphoricum': 'Kali-p.',
  'kreosotum': 'Kreos.',
  'lachesis mutus': 'Lach.',
  'lachesis': 'Lach.',
  'ledum palustre': 'Led.',
  'lycopodium clavatum': 'Lyc.',
  'lycopodium': 'Lyc.',
  'magnesia carbonica': 'Mag-c.',
  'magnesia muriatica': 'Mag-m.',
  'magnesia phosphorica': 'Mag-p.',
  'manganum aceticum': 'Mang.',
  'manganum': 'Mang.',
  'menyanthes trifoliata': 'Meny.',
  'mercurius': 'Merc.',
  'mercurius solubilis': 'Merc.',
  'mercurius vivus': 'Merc.',
  'mezereum': 'Mez.',
  'moschus': 'Mosch.',
  'muriaticum acidum': 'Mur-ac.',
  'natrum carbonicum': 'Nat-c.',
  'natrum muriaticum': 'Nat-m.',
  'natrum phosphoricum': 'Nat-p.',
  'natrum sulphuricum': 'Nat-s.',
  'nitricum acidum': 'Nit-ac.',
  'nitri acidum': 'Nit-ac.',
  'nitrum': 'Kali-n.',
  'nux moschata': 'Nux-m.',
  'nux vomica': 'Nux-v.',
  'oleander': 'Olnd.',
  'opium': 'Op.',
  'petroleum': 'Petr.',
  'phosphoricum acidum': 'Ph-ac.',
  'phosphorus': 'Phos.',
  'phytolacca decandra': 'Phyt.',
  'platina': 'Plat.',
  'plumbum metallicum': 'Plb.',
  'podophyllum peltatum': 'Podo.',
  'psorinum': 'Psor.',
  'pulsatilla nigricans': 'Puls.',
  'pulsatilla': 'Puls.',
  'ranunculus bulbosus': 'Ran-b.',
  'rheum': 'Rheum',
  'rhododendron': 'Rhod.',
  'rhus toxicodendron': 'Rhus-t.',
  'rhus': 'Rhus-t.',
  'rumex crispus': 'Rumx.',
  'ruta graveolens': 'Ruta',
  'sabadilla': 'Sabad.',
  'sabina': 'Sabin.',
  'sambucus nigra': 'Samb.',
  'sanguinaria canadensis': 'Sang.',
  'sarsaparilla': 'Sars.',
  'scilla maritima': 'Squil.',
  'scilla': 'Squil.',
  'secale cornutum': 'Sec.',
  'selenium': 'Sel.',
  'sepia officinalis': 'Sep.',
  'sepia': 'Sep.',
  'silicea terra': 'Sil.',
  'silicea': 'Sil.',
  'spigelia anthelmia': 'Spig.',
  'spigelia': 'Spig.',
  'spongia tosta': 'Spong.',
  'spongia': 'Spong.',
  'stannum metallicum': 'Stann.',
  'stannum': 'Stann.',
  'staphysagria': 'Staph.',
  'staphisagria': 'Staph.',
  'stramonium': 'Stram.',
  'sulphur': 'Sulph.',
  'sulphuricum acidum': 'Sul-ac.',
  'taraxacum': 'Tarax.',
  'terebinthina': 'Ter.',
  'thuja occidentalis': 'Thuj.',
  'thuja': 'Thuj.',
  'tuberculinum': 'Tub.',
  'veratrum album': 'Verat.',
  'veratrum': 'Verat.',
  'veratrum viride': 'Verat-v.',
  'verbascum thapsus': 'Verb.',
  'verbascum': 'Verb.',
  'zincum metallicum': 'Zinc.',
  'zincum': 'Zinc.',
};

export function createRemedyResolver(workDir = process.cwd()) {
  const repRaw = JSON.parse(
    zlib.gunzipSync(fs.readFileSync(path.join(workDir, 'vitalis/data/etl/repertory-publicum.json.gz'))).toString('utf8')
  );

  const byId = new Map();
  const byAbbrev = new Map(); // exact lowercase abbrev without spaces
  const byNormKey = new Map();

  for (const r of repRaw.remedies) {
    byId.set(r.id, r);
    const abLower = r.abbrev.toLowerCase();
    byAbbrev.set(abLower, r);
    byAbbrev.set(abLower.replace(/\.$/, ''), r);

    const kName = normRemedyKey(r.name);
    if (kName && !byNormKey.has(kName)) byNormKey.set(kName, r);
    const kAb = normRemedyKey(r.abbrev);
    if (kAb && !byNormKey.has(kAb)) byNormKey.set(kAb, r);

    const altClean = String(r.alt || '').replace(/^\{|\}$/g, '');
    for (const part of altClean.split(',')) {
      const cleaned = part.replace(/^"|"$|^\s+|\s+$/g, '');
      const kAlt = normRemedyKey(cleaned);
      if (kAlt && !byNormKey.has(kAlt)) byNormKey.set(kAlt, r);
    }
  }

  function lookupAbbrev(abbrev) {
    const clean = abbrev.toLowerCase().trim();
    return byAbbrev.get(clean) || byAbbrev.get(clean.replace(/\.$/, '')) || byNormKey.get(normRemedyKey(clean)) || null;
  }

  for (const [alias, canonical] of Object.entries({ ...CLASSICAL_ABBREV_ALIASES, ...FULL_NAME_ALIASES })) {
    const target = lookupAbbrev(canonical);
    if (target) {
      if (!byNormKey.has(alias)) byNormKey.set(alias, target);
      const nk = normRemedyKey(alias);
      if (nk && !byNormKey.has(nk)) byNormKey.set(nk, target);
    }
  }

  function resolve(rawStr) {
    if (!rawStr) return null;
    const trimmed = decodeHtmlEntities(String(rawStr))
      .replace(/Æ/g, 'Ae')
      .replace(/æ/g, 'ae')
      .replace(/Œ/g, 'Oe')
      .replace(/œ/g, 'oe')
      .replace(/^[^a-zA-Z0-9]+|[^a-zA-Z0-9.]+$/g, '')
      .trim();
    if (!trimmed || trimmed.length < 2) return null;

    // 1. Direct normalized hyphen/dot abbrev checks
    const lower = trimmed.toLowerCase();
    const compact = lower.replace(/\s+/g, '-');
    for (const cand of [lower, compact, lower.replace(/\./g, ''), compact.replace(/\./g, '')]) {
      const hit = byAbbrev.get(cand);
      if (hit) return hit;
    }

    // 2. Norm key lookup
    const nk = normRemedyKey(trimmed);
    if (!nk) return null;
    if (byNormKey.has(nk)) return byNormKey.get(nk);

    // 3. First 2 words or first word fallback for unambiguous binomials (only if >= 5 chars)
    const words = nk.split(' ');
    if (words.length >= 2) {
      const two = `${words[0]} ${words[1]}`;
      if (byNormKey.has(two)) return byNormKey.get(two);
    }
    if (words.length === 1 && words[0].length >= 5) {
      if (byNormKey.has(words[0])) return byNormKey.get(words[0]);
    }
    return null;
  }

  return {
    remedies: repRaw.remedies,
    byId,
    resolve,
  };
}
