const CODES =
  'AD AE AF AG AI AL AM AO AQ AR AS AT AU AW AX AZ BA BB BD BE BF BG BH BI BJ BL BM BN BO BQ BR BS BT BW BY BZ CA CC CD CF CG CH CI CK CL CM CN CO CR CU CV CW CX CY CZ DE DJ DK DM DO DZ EC EE EG EH ER ES ET FI FJ FK FM FO FR GA GB GD GE GF GG GH GI GL GM GN GP GQ GR GT GU GW GY HK HN HR HT HU ID IE IL IM IN IO IQ IR IS IT JE JM JO JP KE KG KH KI KM KN KP KR KW KY KZ LA LB LC LI LK LR LS LT LU LV LY MA MC MD ME MF MG MH MK ML MM MN MO MP MQ MR MS MT MU MV MW MX MY MZ NA NC NE NF NG NI NL NO NP NR NU NZ OM PA PE PF PG PH PK PL PM PN PR PS PT PW PY QA RE RO RS RU RW SA SB SC SD SE SG SH SI SJ SK SL SM SN SO SR SS ST SV SX SY SZ TC TD TF TG TH TJ TK TL TM TN TO TR TT TV TW TZ UA UG UM US UY UZ VA VC VE VG VI VN VU WF WS XK YE YT ZA ZM ZW'.split(' ');

const ALIASES: Record<string, string> = {
  usa: 'US', us: 'US', 'u s a': 'US', 'united states of america': 'US', america: 'US',
  uk: 'GB', 'u k': 'GB', 'great britain': 'GB', britain: 'GB', uae: 'AE', emirates: 'AE', ksa: 'SA',
  turkey: 'TR', turkiye: 'TR', 'ivory coast': 'CI', burma: 'MM', myanmar: 'MM', czechia: 'CZ', 'czech republic': 'CZ',
  holland: 'NL', 'the netherlands': 'NL', palestine: 'PS', macedonia: 'MK', swaziland: 'SZ', 'cape verde': 'CV',
  congo: 'CG', 'dr congo': 'CD', drc: 'CD', 'democratic republic of the congo': 'CD', 'republic of the congo': 'CG',
  'hong kong': 'HK', macau: 'MO', macao: 'MO', korea: 'KR', bosnia: 'BA', 'east timor': 'TL', vatican: 'VA',
};

/** Lower case, no accents, single spaces: "Côte d’Ivoire" becomes "cote d ivoire". */
export function normalizeText(text: string): string {
  return text
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .replace(/&/g, ' and ')
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim();
}

const displayNames = new Intl.DisplayNames(['en'], { type: 'region' });
export const countryName = (code: string) => (/^[A-Z]{2}$/.test(code) ? (displayNames.of(code) ?? code) : code);

const byName = new Map<string, string>([
  ...CODES.map((code): [string, string] => [normalizeText(countryName(code)), code]),
  ...Object.entries(ALIASES),
]);

/** ISO code for a country name or common alias, if the text is one. */
export const findCountry = (text: string) => byName.get(normalizeText(text));
