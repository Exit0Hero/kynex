/**
 * QI Spine's centres, read from the company's own website (qispine.com/locate-us) on 26 Dec 2026.
 * The checked table, with what two sources agree on, is outside this repo in F:\Projects\Kynex\docs\design\centres.
 *
 * NOT YET CONFIRMED BY THE COMPANY. `check` says what is in doubt; it is for the team and is never sent to patients.
 * The website shows one phone number for every centre, so it is kept once (CENTRES_PHONE).
 */
export type RegionId = "mumbai" | "delhi" | "bengaluru" | "pune" | "hyderabad";
export type Centre = {
  id: string;
  name: string;
  region: RegionId;
  /** The city as people say it: Vashi is Navi Mumbai, Sector 18 is Noida. */
  city: string;
  address: string;
  pin: string;
  mapsUrl: string;
  source: string;
  check?: string;
};

export const CENTRES_PHONE = "+918655885566";
/** From the centres' timings block. Several pages also say Sunday 9 am to 5 pm elsewhere: the company must confirm. */
export const CENTRES_HOURS = { monToSat: "8:00 am to 9:00 pm", sunday: "10:00 am to 6:00 pm", sundayConfirmed: false } as const;

const maps = (cid: string) => `https://maps.google.com/maps?cid=${cid}`;
const page = (slug: string) => `https://www.qispine.com/locate-us/spine-clinic-in-${slug}`;

export const CENTRES: readonly Centre[] = [
  // Mumbai and around
  { id: "andheri", name: "Andheri", region: "mumbai", city: "Mumbai", address: "Unit 501, 5th Floor, Durolite House, Link Road, Andheri West", pin: "400053", mapsUrl: maps("7764636291933383841"), source: page("andheri"), check: "The page gives two addresses: Durolite House, and Unit 207, Landmark Building, Link Road. Other listings give only Landmark." },
  { id: "bandra", name: "Bandra", region: "mumbai", city: "Mumbai", address: "7th Floor, Kalpak Optimus, Turner Road, Bandra West", pin: "400050", mapsUrl: maps("13571652782406872876"), source: page("bandra") },
  { id: "borivali", name: "Borivali", region: "mumbai", city: "Mumbai", address: "Shop 201, 2nd Floor, Shree Yashodhan Building, Ramdas Sutrale Marg, Borivali West", pin: "400092", mapsUrl: maps("2019281633675757094"), source: page("borivali"), check: "Other listings give other Borivali addresses." },
  { id: "ghatkopar", name: "Ghatkopar", region: "mumbai", city: "Mumbai", address: "Unit 2, B Wing, Satyam Shopping Complex, Mahatma Gandhi Road, Ghatkopar East", pin: "400077", mapsUrl: maps("10715021838081031742"), source: page("ghatkopar") },
  { id: "marine-lines", name: "Marine Lines", region: "mumbai", city: "Mumbai", address: "2(A)4, 2nd Floor, Maker Bhavan 2, Vitthaldas Thackersey Marg, New Marine Lines", pin: "400020", mapsUrl: maps("7508648680387167407"), source: page("marine-lines") },
  { id: "powai", name: "Powai", region: "mumbai", city: "Mumbai", address: "Unit 22/23/24, 2nd Floor, C Wing, Lake Primrose, Lake Homes, Chandivali, Powai", pin: "400076", mapsUrl: maps("5642956950150767296"), source: page("powai") },
  { id: "thane", name: "Thane", region: "mumbai", city: "Thane", address: "Unit 401, 4th Floor, B Wing, Pinak Galaxy, opposite Goenka International School, Kapurbawdi, Thane West", pin: "400607", mapsUrl: maps("4936065887050778859"), source: page("thane") },
  { id: "navi-mumbai", name: "Vashi", region: "mumbai", city: "Navi Mumbai", address: "Unit 66 and 67, 4th Floor, Mahavir Center, Plot 77, Sector 17, Vashi", pin: "400703", mapsUrl: maps("14430435856630210955"), source: page("navi-mumbai") },
  // Delhi and around
  { id: "dwarka", name: "Dwarka", region: "delhi", city: "Delhi", address: "Plot 28, 1st Floor, Sector 12A, opposite Bal Bharti Public School, above HDFC Bank, Dwarka", pin: "110075", mapsUrl: maps("10517786560329648045"), source: page("dwarka") },
  { id: "east-of-kailash", name: "Greater Kailash", region: "delhi", city: "Delhi", address: "E-11, 1st Floor, Lala Lajpat Rai Road, near Kailash Colony Metro Station, East of Kailash", pin: "110065", mapsUrl: maps("10438982085804284648"), source: page("east-of-kailash"), check: "PIN code from another listing, not on the website. Called Greater Kailash in the list and East of Kailash on its own page." },
  { id: "karkardooma", name: "Karkardooma", region: "delhi", city: "Delhi", address: "C-1, 3rd Floor, Anand Vihar Road, next to RBL Bank, opposite Pushpanjali Medical Centre, Anand Vihar", pin: "110092", mapsUrl: maps("10298809652463031214"), source: page("karkardooma"), check: "Other listings give Jagriti Enclave, near Karkardooma Metro." },
  { id: "rajouri-garden", name: "Rajouri Garden", region: "delhi", city: "Delhi", address: "GN-10, Shivaji Enclave, near Shivaji College, opposite Kwatra Tent, Rajouri Garden", pin: "110027", mapsUrl: maps("16014783751787090738"), source: page("rajouri-garden"), check: "PIN code from other listings, not on the website." },
  { id: "gurugram", name: "Gurgaon", region: "delhi", city: "Gurgaon", address: "UFF-101, 2nd Floor, The Peach Tree, Block C, Sushant Lok Phase I, Sector 43", pin: "122002", mapsUrl: maps("13724293748171919015"), source: page("gurugram") },
  { id: "noida", name: "Noida", region: "delhi", city: "Noida", address: "Plot N12 and N13, 1st Floor, Sector 18", pin: "201301", mapsUrl: maps("11355909374023828794"), source: page("noida") },
  // Bengaluru
  { id: "indiranagar", name: "Indiranagar", region: "bengaluru", city: "Bengaluru", address: "53, 1st Floor, Ajay Towers, 100 Feet Road, above the Ather showroom, Indiranagar", pin: "560038", mapsUrl: "https://www.google.com/maps/search/?api=1&query=QI+Spine+Clinic+Indiranagar+Bengaluru", source: page("indiranagar") },
  { id: "jayanagar", name: "Jayanagar", region: "bengaluru", city: "Bengaluru", address: "279/19-2, 2nd Floor, 46th Cross Road, behind Nalli Silks, Jayanagar", pin: "560041", mapsUrl: maps("10454083168912852317"), source: page("jayanagar"), check: "Other listings give 1574, 4th T Block East." },
  { id: "malleshwaram", name: "Malleshwaram", region: "bengaluru", city: "Bengaluru", address: "76, 4th Floor, A Wing, HVV Plaza, 15th Cross, 4th Main Road, opposite Himanshu School, Malleshwaram", pin: "560055", mapsUrl: maps("16295671015862325947"), source: page("malleshwaram") },
  // Pune
  { id: "aundh", name: "Aundh", region: "pune", city: "Pune", address: "Equity Tower, Plot 5, above Blackberry, before Parihar Chowk, Aundh", pin: "411007", mapsUrl: maps("7809712769836110171"), source: page("aundh") },
  { id: "koregaon-park", name: "Koregaon Park", region: "pune", city: "Pune", address: "Office 101, 1st Floor, Business Avenue, Lane 6, above Cosmos Bank, Koregaon Park", pin: "411001", mapsUrl: maps("11361461685859608511"), source: page("koregaon-park") },
  { id: "kothrud", name: "Kothrud", region: "pune", city: "Pune", address: "1st Floor, New Sai Sayaji Building, Paud Road, above Titan Eyeplus, opposite Kinara Hotel, Kothrud", pin: "411038", mapsUrl: maps("18305607815615883186"), source: page("kothrud") },
  // Hyderabad
  { id: "jubilee-hills", name: "Jubilee Hills", region: "hyderabad", city: "Hyderabad", address: "3rd Floor, PJ Reddy Pearl, beside Croma lane, Road 39, Jubilee Hills", pin: "500033", mapsUrl: maps("1726565204183696505"), source: page("jubilee-hills") },
];

/**
 * The five city areas with centres. `districts` are India Post's names (lower case): living in one of them counts as
 * living near our centres. `names` are what people say or type for the city itself, in English and in Hindi.
 */
export const REGIONS: Record<RegionId, { name: string; nameHi: string; state: string[]; districts: string[]; names: string[] }> = {
  mumbai: { name: "Mumbai", nameHi: "मुंबई", state: ["maharashtra"], districts: ["mumbai", "mumbai suburban", "thane", "raigad", "palghar"], names: ["mumbai", "bombay", "navi mumbai", "new bombay", "thane", "vashi", "मुंबई", "मुम्बई", "बॉम्बे", "नवी मुंबई", "ठाणे", "वाशी"] },
  delhi: { name: "Delhi NCR", nameHi: "दिल्ली NCR", state: ["delhi", "haryana", "uttar pradesh"], districts: ["central", "east", "new delhi", "north", "north east", "north west", "shahdara", "south", "south east", "south west", "west", "gurugram", "gautam buddha nagar", "ghaziabad", "faridabad"], names: ["delhi", "new delhi", "delhi ncr", "ncr", "gurgaon", "gurugram", "noida", "greater noida", "ghaziabad", "faridabad", "दिल्ली", "नई दिल्ली", "गुड़गांव", "गुड़गाँव", "गुरुग्राम", "नोएडा", "ग़ाज़ियाबाद", "गाजियाबाद", "फ़रीदाबाद", "फरीदाबाद"] },
  bengaluru: { name: "Bengaluru", nameHi: "बेंगलुरु", state: ["karnataka"], districts: ["bengaluru urban", "bengaluru rural"], names: ["bengaluru", "bangalore", "bengalooru", "बेंगलुरु", "बैंगलोर", "बंगलौर", "बेंगलुरू"] },
  pune: { name: "Pune", nameHi: "पुणे", state: ["maharashtra"], districts: ["pune"], names: ["pune", "poona", "pimpri chinchwad", "pimpri", "chinchwad", "पुणे", "पूना", "पुना"] },
  hyderabad: { name: "Hyderabad", nameHi: "हैदराबाद", state: ["telangana"], districts: ["hyderabad", "medchal malkajgiri", "ranga reddy"], names: ["hyderabad", "secunderabad", "हैदराबाद", "सिकंदराबाद"] },
};
