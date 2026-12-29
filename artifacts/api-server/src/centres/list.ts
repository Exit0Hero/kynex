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
  nameHi: string;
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
  { id: "andheri", name: "Andheri", nameHi: "अंधेरी", region: "mumbai", city: "Mumbai", address: "Unit 501, 5th Floor, Durolite House, Link Road, Andheri West", pin: "400053", mapsUrl: maps("7764636291933383841"), source: page("andheri"), check: "The page gives two addresses: Durolite House, and Unit 207, Landmark Building, Link Road. Other listings give only Landmark." },
  { id: "bandra", name: "Bandra", nameHi: "बांद्रा", region: "mumbai", city: "Mumbai", address: "7th Floor, Kalpak Optimus, Turner Road, Bandra West", pin: "400050", mapsUrl: maps("13571652782406872876"), source: page("bandra") },
  { id: "borivali", name: "Borivali", nameHi: "बोरीवली", region: "mumbai", city: "Mumbai", address: "Shop 201, 2nd Floor, Shree Yashodhan Building, Ramdas Sutrale Marg, Borivali West", pin: "400092", mapsUrl: maps("2019281633675757094"), source: page("borivali"), check: "Other listings give other Borivali addresses." },
  { id: "ghatkopar", name: "Ghatkopar", nameHi: "घाटकोपर", region: "mumbai", city: "Mumbai", address: "Unit 2, B Wing, Satyam Shopping Complex, Mahatma Gandhi Road, Ghatkopar East", pin: "400077", mapsUrl: maps("10715021838081031742"), source: page("ghatkopar") },
  { id: "marine-lines", name: "Marine Lines", nameHi: "मरीन लाइन्स", region: "mumbai", city: "Mumbai", address: "2(A)4, 2nd Floor, Maker Bhavan 2, Vitthaldas Thackersey Marg, New Marine Lines", pin: "400020", mapsUrl: maps("7508648680387167407"), source: page("marine-lines") },
  { id: "powai", name: "Powai", nameHi: "पवई", region: "mumbai", city: "Mumbai", address: "Unit 22/23/24, 2nd Floor, C Wing, Lake Primrose, Lake Homes, Chandivali, Powai", pin: "400076", mapsUrl: maps("5642956950150767296"), source: page("powai") },
  { id: "thane", name: "Thane", nameHi: "ठाणे", region: "mumbai", city: "Thane", address: "Unit 401, 4th Floor, B Wing, Pinak Galaxy, opposite Goenka International School, Kapurbawdi, Thane West", pin: "400607", mapsUrl: maps("4936065887050778859"), source: page("thane") },
  { id: "navi-mumbai", name: "Vashi", nameHi: "वाशी", region: "mumbai", city: "Navi Mumbai", address: "Unit 66 and 67, 4th Floor, Mahavir Center, Plot 77, Sector 17, Vashi", pin: "400703", mapsUrl: maps("14430435856630210955"), source: page("navi-mumbai") },
  // Delhi and around
  { id: "dwarka", name: "Dwarka", nameHi: "द्वारका", region: "delhi", city: "Delhi", address: "Plot 28, 1st Floor, Sector 12A, opposite Bal Bharti Public School, above HDFC Bank, Dwarka", pin: "110075", mapsUrl: maps("10517786560329648045"), source: page("dwarka") },
  { id: "east-of-kailash", name: "Greater Kailash", nameHi: "ग्रेटर कैलाश", region: "delhi", city: "Delhi", address: "E-11, 1st Floor, Lala Lajpat Rai Road, near Kailash Colony Metro Station, East of Kailash", pin: "110065", mapsUrl: maps("10438982085804284648"), source: page("east-of-kailash"), check: "PIN code from another listing, not on the website. Called Greater Kailash in the list and East of Kailash on its own page." },
  { id: "karkardooma", name: "Karkardooma", nameHi: "कड़कड़डूमा", region: "delhi", city: "Delhi", address: "C-1, 3rd Floor, Anand Vihar Road, next to RBL Bank, opposite Pushpanjali Medical Centre, Anand Vihar", pin: "110092", mapsUrl: maps("10298809652463031214"), source: page("karkardooma"), check: "Other listings give Jagriti Enclave, near Karkardooma Metro." },
  { id: "rajouri-garden", name: "Rajouri Garden", nameHi: "राजौरी गार्डन", region: "delhi", city: "Delhi", address: "GN-10, Shivaji Enclave, near Shivaji College, opposite Kwatra Tent, Rajouri Garden", pin: "110027", mapsUrl: maps("16014783751787090738"), source: page("rajouri-garden"), check: "PIN code from other listings, not on the website." },
  { id: "gurugram", name: "Gurgaon", nameHi: "गुड़गाँव", region: "delhi", city: "Gurgaon", address: "UFF-101, 2nd Floor, The Peach Tree, Block C, Sushant Lok Phase I, Sector 43", pin: "122002", mapsUrl: maps("13724293748171919015"), source: page("gurugram") },
  { id: "noida", name: "Noida", nameHi: "नोएडा", region: "delhi", city: "Noida", address: "Plot N12 and N13, 1st Floor, Sector 18", pin: "201301", mapsUrl: maps("11355909374023828794"), source: page("noida") },
  // Bengaluru
  { id: "indiranagar", name: "Indiranagar", nameHi: "इंदिरानगर", region: "bengaluru", city: "Bengaluru", address: "53, 1st Floor, Ajay Towers, 100 Feet Road, above the Ather showroom, Indiranagar", pin: "560038", mapsUrl: "https://www.google.com/maps/search/?api=1&query=QI+Spine+Clinic+Indiranagar+Bengaluru", source: page("indiranagar") },
  { id: "jayanagar", name: "Jayanagar", nameHi: "जयनगर", region: "bengaluru", city: "Bengaluru", address: "279/19-2, 2nd Floor, 46th Cross Road, behind Nalli Silks, Jayanagar", pin: "560041", mapsUrl: maps("10454083168912852317"), source: page("jayanagar"), check: "Other listings give 1574, 4th T Block East." },
  { id: "malleshwaram", name: "Malleshwaram", nameHi: "मल्लेश्वरम", region: "bengaluru", city: "Bengaluru", address: "76, 4th Floor, A Wing, HVV Plaza, 15th Cross, 4th Main Road, opposite Himanshu School, Malleshwaram", pin: "560055", mapsUrl: maps("16295671015862325947"), source: page("malleshwaram") },
  // Pune
  { id: "aundh", name: "Aundh", nameHi: "औंध", region: "pune", city: "Pune", address: "Equity Tower, Plot 5, above Blackberry, before Parihar Chowk, Aundh", pin: "411007", mapsUrl: maps("7809712769836110171"), source: page("aundh") },
  { id: "koregaon-park", name: "Koregaon Park", nameHi: "कोरेगाँव पार्क", region: "pune", city: "Pune", address: "Office 101, 1st Floor, Business Avenue, Lane 6, above Cosmos Bank, Koregaon Park", pin: "411001", mapsUrl: maps("11361461685859608511"), source: page("koregaon-park") },
  { id: "kothrud", name: "Kothrud", nameHi: "कोथरुड", region: "pune", city: "Pune", address: "1st Floor, New Sai Sayaji Building, Paud Road, above Titan Eyeplus, opposite Kinara Hotel, Kothrud", pin: "411038", mapsUrl: maps("18305607815615883186"), source: page("kothrud") },
  // Hyderabad
  { id: "jubilee-hills", name: "Jubilee Hills", nameHi: "जुबिली हिल्स", region: "hyderabad", city: "Hyderabad", address: "3rd Floor, PJ Reddy Pearl, beside Croma lane, Road 39, Jubilee Hills", pin: "500033", mapsUrl: maps("1726565204183696505"), source: page("jubilee-hills") },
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

/**
 * Well-known parts of the five city areas, as people say them, that India Post's directory does not have under that
 * name or has in several states ("Kurla" is also a village in Gujarat). Only the city area is kept, never a PIN code:
 * Kynex then asks for the PIN code or shows the city's centres. Left out on purpose: Dwarka (also a town in Gujarat).
 */
export const AREAS: Record<RegionId, string> = {
  mumbai:
    "andheri east, andheri west, bandra east, bandra west, khar, khar west, santacruz, santacruz east, santacruz west, vile parle, vile parle east, vile parle west, juhu, versova, lokhandwala, oshiwara, jogeshwari, goregaon, goregaon east, goregaon west, malad, malad east, malad west, kandivali, kandivali east, kandivali west, dahisar, mira road, bhayandar, vasai, virar, nalasopara, naigaon, dadar, dadar east, dadar west, matunga, mahim, sion, wadala, worli, lower parel, parel, prabhadevi, byculla, colaba, churchgate, fort, cuffe parade, nariman point, malabar hill, breach candy, grant road, mumbai central, tardeo, kurla, chembur, govandi, mankhurd, vikhroli, kanjurmarg, bhandup, mulund, mulund east, mulund west, hiranandani, chandivali, sakinaka, marol, ghatkopar west, thane east, thane west, ghodbunder road, kalwa, mumbra, airoli, ghansoli, kopar khairane, turbhe, sanpada, nerul, seawoods, belapur, cbd belapur, kharghar, kamothe, kalamboli, panvel, ulwe, dombivli, kalyan, ulhasnagar, ambernath, badlapur, bhiwandi",
  delhi:
    "rohini, pitampura, shalimar bagh, model town, ashok vihar, punjabi bagh, paschim vihar, janakpuri, vikaspuri, uttam nagar, karol bagh, patel nagar, connaught place, chandni chowk, lajpat nagar, defence colony, south extension, green park, hauz khas, saket, malviya nagar, vasant kunj, vasant vihar, munirka, rk puram, greater kailash, gk 1, gk 2, kalkaji, nehru place, okhla, jasola, sarita vihar, chittaranjan park, cr park, mayur vihar, laxmi nagar, preet vihar, anand vihar, vivek vihar, dilshad garden, shahdara, civil lines delhi, indirapuram, vasundhara, vaishali, raj nagar extension, noida extension, greater noida west, dlf phase 1, dlf phase 2, dlf phase 3, dlf phase 4, dlf phase 5, sushant lok, south city, sohna road, golf course road, palam vihar, manesar",
  bengaluru:
    "koramangala, hsr layout, btm layout, jp nagar, banashankari, basavanagudi, bannerghatta road, electronic city, whitefield, marathahalli, bellandur, sarjapur road, mg road, brigade road, ulsoor, domlur, cv raman nagar, kr puram, hebbal, yelahanka, rt nagar, sadashivanagar, rajajinagar, vijayanagar bangalore, yeshwanthpur, jalahalli, peenya, kengeri, rr nagar, rajarajeshwari nagar, frazer town, kalyan nagar, kammanahalli, hennur, thanisandra, manyata",
  pune:
    "baner, balewadi, wakad, hinjewadi, hinjawadi, pashan, bavdhan, warje, karve nagar, erandwane, deccan, shivajinagar pune, camp, kalyani nagar, viman nagar, kharadi, wagholi, hadapsar, magarpatta, kondhwa, nibm, wanowrie, bibwewadi, katraj, swargate, sinhagad road, dhankawadi, pimple saudagar, pimple nilakh, pimple gurav, nigdi, akurdi, bhosari, vishrantwadi",
  hyderabad:
    "banjara hills, film nagar, gachibowli, hitech city, hi tech city, madhapur, kondapur, manikonda, nanakramguda, financial district, kukatpally, kphb, miyapur, nizampet, bachupally, ameerpet, begumpet, somajiguda, punjagutta, sr nagar, mehdipatnam, tolichowki, attapur, himayatnagar, abids, nampally, koti, dilsukhnagar, lb nagar, uppal, tarnaka, habsiguda, malkajgiri, alwal, kompally, sainikpuri, as rao nagar, trimulgherry, marredpally",
};

/** Big cities with no centre, under names India Post does not use for the district. They go to the app-only journey. */
export const FAR_CITIES =
  "calcutta, kolkata, howrah, madras, chennai, kochi, cochin, trivandrum, calicut, kozhikode, mysore, mysuru, mangalore, mangaluru, hubli, belgaum, baroda, vadodara, ahmedabad, surat, rajkot, gandhinagar, vizag, visakhapatnam, vijayawada, tirupati, warangal, nashik, nasik, nagpur, aurangabad, sambhajinagar, kolhapur, solapur, goa, panaji, panjim, margao, jaipur, jodhpur, udaipur, kota, ajmer, lucknow, kanpur, agra, varanasi, banaras, benares, allahabad, prayagraj, meerut, bareilly, dehradun, haridwar, chandigarh, mohali, panchkula, ludhiana, amritsar, jalandhar, shimla, jammu, srinagar, indore, bhopal, gwalior, jabalpur, raipur, bhilai, ranchi, jamshedpur, dhanbad, patna, gaya, bhubaneswar, cuttack, guwahati, siliguri, shillong, imphal, agartala, coimbatore, madurai, trichy, salem, vellore, pondicherry, puducherry, लखनऊ, कोलकाता, चेन्नई, अहमदाबाद, सूरत, नागपुर, नासिक, जयपुर, इंदौर, भोपाल, पटना, चंडीगढ़, गोवा, वाराणसी, बनारस, कानपुर, आगरा, रांची, रायपुर, देहरादून, गुवाहाटी, लुधियाना, अमृतसर, वडोदरा";
