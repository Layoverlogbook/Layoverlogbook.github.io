/* Around the world: one photo of every country, sliding along the bottom of the Roster tab.
   Tap one for its weather, money, language, plugs and emergency number.
   Photos come from Wikimedia Commons (free licences); each one links to its page there, with the photographer and licence. */
(function () {
  "use strict";
  /* country | what the photo shows | folder | file name on Wikimedia Commons */
  var PIC = "QA|Souq Waqif, Doha|57|Souq_Waqif,_Doha,_Catar,_2013-08-05,_DD_84.JPG;" +
    "AE|Burj Khalifa, Dubai|90|Burj_Khalifa_(worlds_tallest_building)_and_the_Dubai_skyline_(25781049892).jpg;GB|Tower Bridge, London|59|Tower_Bridge_at_Dawn.jpg;" +
    "IE|Cliffs of Moher|d1|Cliffs-Of-Moher-OBriens-From-South.JPG;FR|Eiffel Tower, Paris|85|Tour_Eiffel_Wikimedia_Commons_(cropped).jpg;" +
    "DE|Brandenburg Gate, Berlin|a6|Brandenburger_Tor_abends.jpg;NL|Magere Brug, Amsterdam|aa|Amsterdam_Magere_Brug_3.jpg;" +
    "BE|Grand-Place, Brussels|26|Grand-Place,_Brussels_-_panorama,_June_2018.jpg;CH|Matterhorn|60|Matterhorn_from_Domhütte_-_2.jpg;AT|Hallstatt|b0|Hallstatt_-_Zentrum_.JPG;" +
    "IT|Colosseum, Rome|de|Colosseo_2020.jpg;ES|Sagrada Família, Barcelona|23|Fachada_de_la_Sagrada_Familia_-_2026_-_a.jpg;" +
    "PT|Belém Tower, Lisbon|65|Torre_Belém_April_2009-4a.jpg;GR|Oia, Santorini|37|Oia_sunset_-_panoramio_(2).jpg;TR|Hagia Sophia, Istanbul|4a|Hagia_Sophia_(228968325).jpeg;" +
    "DK|Nyhavn, Copenhagen|ad|The_Nyhavn_Canal_3.jpg;NO|Reine, Lofoten|d9|Reine_at_Reinefjorden,_2010_September.jpg;" +
    "SE|Gamla Stan, Stockholm|8a|Gamla_stan_September_2014_01.jpg;FI|Helsinki Cathedral|7d|Kirkko3.png;PL|Castle Square, Warsaw|7a|Castle_Square_(22346p).jpg;" +
    "CZ|Charles Bridge, Prague|22|Prague_07-2016_view_from_Lesser_Town_Tower_of_Charles_Bridge_img3.jpg;" +
    "HU|Parliament, Budapest|99|Hungarian_Parliament_Building_from_across_the_Danube,_2025-01-11.jpg;RO|Bran Castle|17|Castelul_Bran2.jpg;" +
    "BG|Alexander Nevsky Cathedral, Sofia|c0|Catedral_de_Alejandro_Nevski_--_2019_--_Sofía,_Bulgaria.jpg;GE|Narikala, Tbilisi|45|Tbilisi_IMG_8846_1920.jpg;" +
    "AZ|Baku|db|Baku_city_at_night.jpg;AM|Cascade, Yerevan|1f|Cascade,_Yerevan,_July_2023_17_27_24_039000.jpeg;KZ|Ascension Cathedral, Almaty|4c|Zenkov_cathedral.jpg;" +
    "UZ|Registan, Samarkand|8c|RegistanSquare_Samarkand.jpg;US|Statue of Liberty, New York|89|Front_view_of_Statue_of_Liberty_(cropped).jpg;" +
    "CA|Moraine Lake|c5|Moraine_Lake_17092005.jpg;BR|Christ the Redeemer, Rio de Janeiro|4f|Christ_the_Redeemer_-_Cristo_Redentor.jpg;" +
    "AR|Perito Moreno Glacier|c8|Perito_Moreno_Glacier_2023.jpg;CO|Monserrate, Bogotá|8f|2017_Bogotá_Basílica_del_Señor_Caído_de_Monserrate.jpg;" +
    "EG|Pyramids of Giza|96|Pyramids_of_the_Giza_Necropolis.jpg;" +
    "MA|Chefchaouen|7c|Chefchaouen-the-blue-city-of-morocco-with-palm-trees-and-the-mountain-view-in-the-backrgound.jpg;TN|Sidi Bou Said|05|Sidi_Chebaan.jpg;" +
    "DZ|Notre-Dame d'Afrique, Algiers|95|Notre_Dame_d'Afrique2_cropped.jpg;KE|Nairobi National Park|64|Lions_of_Kenya_02.jpg;" +
    "ET|Church of Saint George, Lalibela|aa|Lalibela,_san_giorgio,_esterno_24.jpg;TZ|Serengeti National Park|0b|Serengeti-Landscape-2012.JPG;" +
    "UG|Murchison Falls|95|Murchison_Twin_Falls,_Uganda_(16093084916).jpg;RW|Kigali|2d|High_Angle_View_Of_Kigali_City_Street_on_November_29,_2018._Emmanuel_Kwizera.jpg;" +
    "NG|Zuma Rock|cb|Zuma_Rock.jpg;GH|Cape Coast Castle|a0|Cape_Coast_Castle,_Cape_Coast,_Ghana.JPG;ZA|Table Mountain, Cape Town|dc|Table_Mountain_DanieVDM.jpg;" +
    "MZ|Maputo|36|Maputo_seen_from_southeast_-_October_2006_(cropped).jpg;ZM|Victoria Falls|da|Cataratas_Victoria,_Zambia-Zimbabue,_2018-07-27,_DD_04.jpg;" +
    "ZW|Great Zimbabwe|d4|Conical_Tower_-_Great_Enclosure_III_(33736918448).jpg;NA|Sossusvlei|22|Sossusvlei.jpg;" +
    "SC|Anse Source d'Argent, La Digue|97|La_Digue_asv2024-10_img22_Union_Estate.jpg;MU|Le Morne Brabant|18|Le_Morne_Peninsula_in_Mauritius_(53697779236).jpg;" +
    "SA|Al-Balad, Jeddah|db|Old_Jeddah_(Al_Balad)_architecture_3_Feb_2022.jpg;KW|Kuwait City|fa|Kuwait_City_Skyline_1.jpg;BH|Qal'at al-Bahrain|83|Bahrain_Fort_March_2015.JPG;" +
    "OM|Al Alam Palace, Muscat|44|Al_Alam_Palace.jpg;JO|Petra|e8|Al_Deir_Petra.JPG;LB|Pigeons' Rock, Beirut|2d|Beirut-Rouche_rock_view1.jpg;" +
    "IQ|Citadel of Erbil|34|Hawler_Castle.jpg;IR|Azadi Tower, Tehran|23|Azadi_Tower_(29358497718).jpg;PK|Badshahi Mosque, Lahore|c8|Badshahi_Mosque_front_picture.jpg;" +
    "IN|Taj Mahal, Agra|1d|Taj_Mahal_(Edited).jpeg;LK|Sigiriya|e6|Sigiriya_(141688197).jpeg;MV|Malé|83|Malé.jpg;" +
    "NP|Boudha Stupa, Kathmandu|71|Boudhanath_Stupa_–_A_Sacred_Buddhist_Monument_of_Kathmandu,_Nepal.jpg;BD|Ahsan Manzil, Dhaka|16|Ahsan_Manzil-Front_View.jpg;" +
    "TH|Maya Bay, Ko Phi Phi Le|34|Maya_Bay,_Thailand_by_Mike_Clegg_Photography.jpg;MY|Batu Caves, Kuala Lumpur|8f|Batu_Caves_stairs_2022-05.jpg;" +
    "SG|Marina Bay Sands|c7|Marina_Bay_Sands_(I).jpg;ID|Tanah Lot, Bali|8d|TanahLot_2014.JPG;PH|El Nido, Palawan|c7|El_Nido_Bay_December_2018.jpg;" +
    "VN|Hạ Long Bay|79|Ha_Long_Bay_in_2019.jpg;KH|Angkor Wat|41|Angkor_Wat.jpg;HK|Hong Kong Island|a4|Hong_Kong_Island_Skyline_201108.jpg;" +
    "CN|Great Wall of China|23|The_Great_Wall_of_China_at_Jinshanling-edit.jpg;TW|Taipei|ea|Taipei_Skyline_2022.06.29.jpg;" +
    "KR|Bukchon Hanok Village, Seoul|2e|Bukchon_Hanok_Village_01.jpg;JP|Itsukushima Shrine|ef|Itsukushima_Shrine_Torii_Gate_(13890465459).jpg;" +
    "AU|Sydney Opera House|38|Sydney_opera_house_side_view.jpg;NZ|Milford Sound|b6|Milford_Sound_(New_Zealand).JPG;" +
    "RU|Saint Basil's Cathedral, Moscow|18|Saint_Basil's_Cathedral_in_Moscow.jpg;MX|Chichen Itza|51|Chichen_Itza_3.jpg;CL|Moai, Easter Island|50|AhuTongariki.JPG;" +
    "PE|Machu Picchu|bb|Machu_Picchu,_2023_(012).jpg;CY|Petra tou Romiou|9a|Roca_de_Afrodita,_Chipre,_2021-12-10,_DD_65.jpg;" +
    "HR|Plitvice Lakes|39|View_in_Plitvice_Lakes_National_Park.jpg;IS|Skógafoss|8c|2008-05-24_35_Skógafoss.jpg;" +
    "RS|Belgrade Fortress|3b|P037152-661920_-_Belgrade_fortress_stand_at_the_downtown_of_Belgrade.jpg;" +
    "AO|Kalandula Falls|95|Kalandula_waterfalls_of_the_Lucala-River_in_Malange,_Angola.JPG;" +
    "BJ|Great Mosque, Porto-Novo|d9|Grande_Mosquee_Porto-Novo_Benin_Joseph_Herve_Ahissou.jpg;BW|Okavango Delta|e8|Okavango_Delta,_Botswana1.jpg;" +
    "BF|Ouagadougou|f3|Ouagadougou_Skyline.jpg;BI|Bujumbura|f9|BujumburaFromCathedral.jpg;CV|Pico do Fogo|f8|Cape_Verde_Pico_do_Fogo_b.jpg;" +
    "CM|Mount Cameroon|bd|Mount_Cameroon_view_from_Buea_(Soppo).jpg;CF|Boali Falls|a3|Republique_Centrafricaine_-_Boali_-_Chutes_de_Boali.jpg;" +
    "TD|Ennedi Plateau|2a|24_Kamele_ziehen_zur_Wasserstelle_im_Ennedi-Gebirge_im_Tschad.jpg;KM|Moroni|94|Moroni-Harbour.jpg;CG|Brazzaville|43|Les_lieux_de_Brazzaville_03.jpg;" +
    "CD|Mount Nyiragongo|13|An_aerial_view_of_the_towering_volcanic_peak_of_Mt._Nyiragongo.jpg;CI|Grand-Bassam|7d|800px-Grand-Bassam.jpg;DJ|Moucha Island|fe|Moucha_Island.jpg;" +
    "GQ|St. Elizabeth's Cathedral, Malabo|0d|Santa_Isabel_Malabo_20131224_140204.jpg;ER|Fiat Tagliero Building, Asmara|45|Fiat_tagliero,_08.JPG;" +
    "SZ|Mlilwane Wildlife Sanctuary|00|Zabras_in_Mlilwane_Wildlife_Sanctuary.jpg;GA|Lopé National Park|8d|Lopé_National_Park_river_crop.jpg;" +
    "GM|Arch 22, Banjul|83|Gambia_banjul_arch22.JPG;GN|Conakry|51|Ville_de_Conaky.jpg;GW|Bubaque, Bijagós Islands|bd|Bubaque_port.jpg;" +
    "LS|Maletsunyane Falls|8d|Maletsunyanefalls.JPG;LR|Monrovia|25|Liberia,_Africa_-_panoramio_(256).jpg;LY|Leptis Magna|33|Leptis_Magna_(29)_(8288918733).jpg;" +
    "MG|Avenue of the Baobabs|38|Adansonia_grandidieri_Pat_Hooper.jpg;MW|Cape Maclear, Lake Malawi|80|Otter_Point,_Cape_Maclear_(Malawi).jpg;" +
    "ML|Great Mosque of Djenné|75|Djenne_great_mud_mosque.jpg;MR|Chinguetti|c3|Chinguetti-Vue_Goblale_Vieille_ville.jpg;" +
    "NE|Agadez Mosque|62|1997_277-9A_Agadez_mosque_cropped.jpg;SN|Gorée Island|5c|Ile-de-goree.jpg;ST|Pico Cão Grande|cb|Pico_Cão_Grande.jpg;" +
    "SL|Freetown|4c|Freetown-aerialview.jpg;SO|Lido Beach, Mogadishu|0e|Lido_beach_from_the_sea_in_Mogadishu.jpg;" +
    "SS|John Garang Square, Juba|a6|John_Garang_Mausoleum_Square_in_Juba.JPG;SD|Pyramids of Meroë|e6|NubianMeroePyramids30sep2005(2).jpg;" +
    "TG|Koutammakou|65|Togo_Taberma_house_02.jpg;AF|Band-e Amir National Park|aa|Afghanistan's_Grand_Canyon.jpg;BT|Paro Taktsang|a6|Paro_Taktsang,_Bhutan_(edited).jpg;" +
    "BN|Omar Ali Saifuddien Mosque|2b|Sultan_Omar_Ali_Saifuddin_Mosque_with_the_ceremonial_ship.jpg;KG|Issyk-Kul|79|Issykkul_plyag.jpg;" +
    "LA|Pha That Luang, Vientiane|49|Pha_That_Luang,_July_2023.jpg;MN|Gandantegchinlen Monastery, Ulaanbaatar|ff|Gandantegchinlen_Monastery_(2024).jpg;" +
    "MM|Shwedagon Pagoda, Yangon|c4|Shwedagon_Pagoda_2017.jpg;KP|Pyongyang|f1|The_Mansudae_Housing_Complex_and_Ryugyong_Hotel_in_the_distance_(11641467033).jpg;" +
    "SY|Umayyad Mosque, Damascus|d5|Umayyad_Mosque,_Damascus.jpg;TJ|Iskanderkul|23|Iskander-kul,_Tajikistan.JPG;TL|Cristo Rei, Dili|49|Christ_Dili.jpg;" +
    "TM|Darvaza gas crater|8a|Darvasa_gas_crater_panorama.jpg;IL|Jaffa|a3|ISR-2013-Aerial-Jaffa-Port_of_Jaffa.jpg;" +
    "PS|Church of the Nativity, Bethlehem|61|Church_of_the_Nativity_(7703592746).jpg;YE|Dar al-Hajar|0a|Dar_al_hajar_edit.jpg;AL|Berat|f1|Berat_57.jpg;" +
    "AD|Ordino|ae|HPIM0307.JPG;BY|Mir Castle|d6|Комплекс_Мирского_замка.JPG;BA|Stari Most, Mostar|d7|Mostar_Old_Town_Panorama_2007.jpg;" +
    "EE|Tallinn Old Town|ed|Old_Town_of_Tallinn,_Tallinn,_Estonia_-_panoramio_(58).jpg;" +
    "LV|House of the Blackheads, Riga|03|House_of_Blackheads_at_Dusk_3,_Riga,_Latvia_-_Diliff.jpg;LI|Vaduz Castle|28|Liechtenstein_asv2022-10_img22_Vaduz_Schloss.jpg;" +
    "LT|Trakai Island Castle|77|Traku_pilis_by_Augustas_Didzgalvis.jpg;LU|Vianden Castle|f6|Burg_Vianden,_Luxemburg.jpg;MT|Valletta|b7|St_Sebastian_Curtain_(cropped).jpg;" +
    "MD|Old Orhei|a9|Stanca_deasupra_Rautului_Butuceni.jpg;MC|Port Hercules|6a|Port_Hercules,_Monaco.jpg;ME|Sveti Stefan|48|Sveti_Stefan_(06).jpg;" +
    "MK|Ohrid|82|03760-Ohrid_(16064511578).jpg;SM|Guaita|37|Guaita_Fortress_-_San_Marino_-_2024_02_13_-_GT_02_(details).jpg;SK|Bratislava Castle|b4|Bratislava_-_Burg_(b).JPG;" +
    "SI|Lake Bled|84|Lake_Bled_from_the_Mountain.jpg;UA|Saint Sophia Cathedral, Kyiv|61|80-391-0151_Kyiv_St.Sophia's_Cathedral_RB_18_2_(cropped).jpg;" +
    "VA|St. Peter's Basilica|f5|Basilica_di_San_Pietro_in_Vaticano_September_2015-1a.jpg;XK|Prizren|e5|37_Prizreni_-_Xhamia_e_Sinan_Pashës_-_The_Sinan_Pasha_Moscue.JPG;" +
    "AG|English Harbour|05|Antigua_Shirley's_Heights_English_Harbour.jpg;BS|Pig Beach, Exuma|2b|Vorobek_Bahamas_-_swimming_pigs.jpg;BB|Bathsheba|1d|Bathsheba,_Barbados_08.jpg;" +
    "BZ|Great Blue Hole|61|Great_Blue_Hole.jpg;CR|Arenal Volcano|3a|Arenal_volcano_(70785p)_(cropped).jpg;CU|Malecón, Havana|30|Havana_malecon_(cropped).jpg;" +
    "DM|Trafalgar Falls|86|Trafalgar_Falls_at_Morne_Trois_Pitons_National_Park.jpg;" +
    "DO|Ciudad Colonial, Santo Domingo|35|Aerial_view_Ciudad_Colonial_Santo_Domingo_09_2019_0067.jpg;SV|Izalco volcano|8b|Izalco_Volcano_from_Santa_Ana_Volcano.jpg;" +
    "GD|St. George's|f8|Kathedrale_von_St._George's_auf_Grenada.jpg;GT|Tikal|75|Tikal_3.jpg;HT|Citadelle Laferrière|76|Citadelle_Laferrière.jpg;" +
    "HN|West Bay, Roatán|58|Westbay2106.jpg;JM|Dunn's River Falls|41|Dunns_River_Falls_climb.JPG;NI|Granada|8f|Nicaragua_2017-03-15_(33978834325).jpg;" +
    "PA|Casco Viejo, Panama City|17|Casco_Antiguo_(San_Felipe)_-_Pamama.jpg;KN|Brimstone Hill Fortress|cb|BrimstoneHill01.jpg;LC|The Pitons|44|Pitons-aerial.jpg;" +
    "VC|Tobago Cays|a3|Tobagocays2018.jpg;TT|Port of Spain|eb|POS_at_night_Skyline.jpg;BO|Salar de Uyuni|4a|Salar_Uyuni_au01.jpg;" +
    "EC|Cotopaxi|20|Cotopaxi_volcano_2008-06-27T1322.jpg;GY|Kaieteur Falls|e2|GuyanaKaieteurFalls2004.jpg;PY|La Santísima Trinidad de Paraná|61|Trinidad_(Paraguay).JPG;" +
    "SR|Fort Zeelandia, Paramaribo|90|Fort_Zeelandia_top_view_(photo_5)_located_at_Abraham_Crijnssenweg_1_paramaribo,_suriname.jpg;UY|Punta del Este|47|Пунта-дель-Эсте.jpg;" +
    "VE|Angel Falls|e9|SaltoAngel1.jpg;FJ|Mamanuca Islands|31|Mamanuca.jpg;KI|South Tarawa|b5|South_Tarawa_from_the_air.jpg;MH|Majuro Atoll|a2|Eneko_Islet_02.JPG;" +
    "FM|Nan Madol, Pohnpei|c3|Nan_madol.jpg;NR|Buada Lagoon|64|Buada_Lagoon,_Nauru_2007.jpg;PW|Rock Islands|d3|Ngerukewid-2016-aerial-view-Luka-Peternel.jpg;" +
    "PG|Tavurvur volcano|3f|Tavurvur_volcano_2.jpg;WS|Lalomanu Beach|5a|Lalomanu_Beach_-_Samoa.jpg;SB|Honiara|3a|Honiara_View.jpg;TO|Haʻamonga ʻa Maui|17|Haʻamonga.jpg;" +
    "TV|Funafuti|91|Funafuti_airport_-_Fiji_Airways.jpg;VU|Mount Yasur|06|Mount_Yasur_eruption_2006,_Tanna_Island,_Vanuatu,_VAN_0516.jpg;MO|Ruins of Saint Paul's|fc|大三巴牌坊.jpg;" +
    "PR|Castillo San Felipe del Morro, San Juan|0a|Castillo_San_Felipe_Del_Morro_(16869927311).jpg;GP|Îles des Saintes|8a|Les_Saintes_vues_avion.jpg;" +
    "MQ|Diamond Rock|df|Diamond_Rock.jpg;GF|Salvation Islands|df|Îles_du_Salut.jpg;RE|Piton de la Fournaise|37|Piton_de_la_Fournaise,_Réunion_Island_(High_Resolution).jpg;" +
    "YT|Mamoudzou|18|Mamoudzou_(10029936275).jpg;PF|Mount Otemanu, Bora Bora|1c|Borabora-2.jpg;NC|Amédée Lighthouse|a5|Nouméa_Phare_Amédée.JPG;" +
    "GU|Two Lovers Point|39|Two_Lovers_Point_from_Tumon_Bay.JPG;MP|Mañagaha|0d|Managaha_SW_2014.JPG;AS|National Park of American Samoa|3c|Pola_Islands_Tutuila_NPS.jpg;" +
    "CK|Muri Beach, Rarotonga|9c|Muri_Beach,_Rarotonga,_Cook_Islands.jpg;NU|Alofi|46|Alofi_Visitor_Information_Centre.jpg;" +
    "AW|Eagle Beach|d3|Mangrove_tree_(Conocarpus_erectus)_at_Eagle_Beach,_Aruba_2019.jpg;CW|Willemstad|22|Handelskade_in_Willemstad.jpg;" +
    "SX|Maho Beach|3d|Corsair_Airbus_A330_at_SXM_Bidini.jpg;BQ|Kralendijk, Bonaire|38|BONAIRE-kralendijk-hafen-2.jpg;BM|Horseshoe Bay|1c|Horseshoebay.Bermuda.JPG;" +
    "KY|Seven Mile Beach|52|Seven_Mile_Beach_cayman_sun.jpg;TC|Turtle Cove, Providenciales|54|Turtle_Cove_Providenciales_Beach.jpg;VI|Trunk Bay, St. John|7b|StJohnTrunkBay.jpg;" +
    "VG|The Baths, Virgin Gorda|e0|TheBaths_VirginGorda_BVI.jpg;AI|Sandy Ground|46|Anguilla-sandy-ground-overlook.jpg;MS|Soufrière Hills|68|Soufriere_Hills.jpg;" +
    "BL|Gustavia|5c|Gustavia_Harbor,_Saint-Barthélemy.jpg;MF|Marigot|e7|Marigot_2.jpg;GI|Catalan Bay|b5|Catalan_Bay_Gibraltar.jpg;" +
    "GL|Nuuk|8d|Nuuk,_Greenland_skyline_aerial_view.jpg;FO|Gásadalur|d0|Gásadalur_(51256491640).jpg;JE|Mont Orgueil|ec|Lé_Vièr_Châté_Septembre_2009.jpg;" +
    "GG|Castle Cornet|97|Castle_Cornet,_Guernsey.jpg;IM|Peel Castle|4a|Isle_of_Man_Peel_Castle.jpg;AX|Kastelholm Castle|be|Kastelholm-aerial-2017-midsommar-2.png;" +
    "SJ|Longyearbyen|06|Longyearbyen-spisshus-2022.jpg;PM|Saint-Pierre|f8|Saint_Pierre_village_from_the_Observatoire_de_l’Anse_à_Pierre,_above_the_harbour_and_breakwater.png;" +
    "FK|Stanley|50|Aerial_photo_Port_Stanley.jpg;SH|Jamestown|72|Overlooking_Jamestown_from_the_south.jpg;" +
    "WF|Mata Utu|6f|287_Place_Sagato_Soane_le_lendemain_de_la_fête_du_territoire_2017_(36269295603).jpg;NF|Kingston|20|Norfolk_Island_jail1.jpg;" +
    "CX|Flying Fish Cove|f5|Flying_Fish_Cove_at_Christmas_Island.jpg;CC|Cocos (Keeling) Islands|80|Cocos_(Keeling)_Islands_(32206670676).jpg";
  var LANG = "QA=Arabic|AE=Arabic|GB=English|IE=English, Irish|FR=French|DE=German|NL=Dutch|BE=Dutch, French, German|CH=German, French, Italian|AT=German|IT=Italian|ES=Spanish|" +
    "PT=Portuguese|GR=Greek|TR=Turkish|DK=Danish|NO=Norwegian|SE=Swedish|FI=Finnish, Swedish|PL=Polish|CZ=Czech|HU=Hungarian|RO=Romanian|BG=Bulgarian|GE=Georgian|" +
    "AZ=Azerbaijani|AM=Armenian|KZ=Kazakh, Russian|UZ=Uzbek|US=English|CA=English, French|BR=Portuguese|AR=Spanish|CO=Spanish|EG=Arabic|MA=Arabic, Tamazight, French|" +
    "TN=Arabic, French|DZ=Arabic, Tamazight, French|KE=Swahili, English|ET=Amharic|TZ=Swahili, English|UG=English, Swahili|RW=Kinyarwanda, English, French|NG=English|" +
    "GH=English|ZA=English, Zulu, Xhosa, Afrikaans|MZ=Portuguese|ZM=English|ZW=English, Shona, Ndebele|NA=English|SC=Creole, English, French|MU=Creole, English, French|" +
    "SA=Arabic|KW=Arabic|BH=Arabic|OM=Arabic|JO=Arabic|LB=Arabic, French|IQ=Arabic, Kurdish|IR=Persian|PK=Urdu, English|IN=Hindi, English|LK=Sinhala, Tamil|MV=Dhivehi|" +
    "NP=Nepali|BD=Bengali|TH=Thai|MY=Malay|SG=English, Mandarin, Malay, Tamil|ID=Indonesian|PH=Filipino, English|VN=Vietnamese|KH=Khmer|HK=Cantonese, English|CN=Mandarin|" +
    "TW=Mandarin|KR=Korean|JP=Japanese|AU=English|NZ=English, Māori|RU=Russian|MX=Spanish|CL=Spanish|PE=Spanish, Quechua|CY=Greek, Turkish|HR=Croatian|IS=Icelandic|RS=Serbian|" +
    "AO=Portuguese|BJ=French|BW=English, Setswana|BF=French, Mooré|BI=Kirundi, French, English|CV=Portuguese, Cape Verdean Creole|CM=French, English|CF=French, Sango|" +
    "TD=French, Arabic|KM=Comorian, Arabic, French|CG=French|CD=French, Lingala, Swahili|CI=French|DJ=French, Arabic|GQ=Spanish, French|ER=Tigrinya, Arabic, English|" +
    "SZ=Swazi, English|GA=French|GM=English|GN=French|GW=Portuguese, Creole|LS=Sesotho, English|LR=English|LY=Arabic|MG=Malagasy, French|MW=English, Chichewa|" +
    "ML=French, Bambara|MR=Arabic, French|NE=Hausa, French|SN=French, Wolof|ST=Portuguese|SL=English, Krio|SO=Somali, Arabic|SS=English, Arabic|SD=Arabic, English|TG=French|" +
    "AF=Dari, Pashto|BT=Dzongkha, English|BN=Malay, English|KG=Kyrgyz, Russian|LA=Lao|MN=Mongolian|MM=Burmese|KP=Korean|SY=Arabic|TJ=Tajik, Russian|TL=Tetum, Portuguese|" +
    "TM=Turkmen, Russian|IL=Hebrew, Arabic|PS=Arabic|YE=Arabic|AL=Albanian|AD=Catalan, Spanish, French|BY=Belarusian, Russian|BA=Bosnian, Croatian, Serbian|EE=Estonian|" +
    "LV=Latvian|LI=German|LT=Lithuanian|LU=Luxembourgish, French, German|MT=Maltese, English|MD=Romanian|MC=French|ME=Montenegrin|MK=Macedonian, Albanian|SM=Italian|SK=Slovak|" +
    "SI=Slovene|UA=Ukrainian|VA=Italian, Latin|XK=Albanian, Serbian|AG=English|BS=English|BB=English|BZ=English, Spanish|CR=Spanish|CU=Spanish|DM=English|DO=Spanish|SV=Spanish|" +
    "GD=English|GT=Spanish|HT=Haitian Creole, French|HN=Spanish|JM=English, Jamaican Patois|NI=Spanish|PA=Spanish|KN=English|LC=English|VC=English|TT=English|" +
    "BO=Spanish, Quechua, Aymara|EC=Spanish|GY=English|PY=Spanish, Guaraní|SR=Dutch|UY=Spanish|VE=Spanish|FJ=English, Fijian, Hindi|KI=Gilbertese, English|" +
    "MH=Marshallese, English|FM=English|NR=Nauruan, English|PW=Palauan, English|PG=Tok Pisin, English|WS=Samoan, English|SB=English, Pijin|TO=Tongan, English|" +
    "TV=Tuvaluan, English|VU=Bislama, English, French|MO=Cantonese, Portuguese|PR=Spanish, English|GP=French|MQ=French|GF=French|RE=French|YT=French, Shimaore|" +
    "PF=French, Tahitian|NC=French|GU=English, Chamorro|MP=English, Chamorro|AS=Samoan, English|CK=English, Cook Islands Māori|NU=Niuean, English|AW=Dutch, Papiamento|" +
    "CW=Papiamento, Dutch, English|SX=English, Dutch|BQ=Dutch, Papiamento|BM=English|KY=English|TC=English|VI=English|VG=English|AI=English|MS=English|BL=French|MF=French|" +
    "GI=English, Spanish|GL=Greenlandic, Danish|FO=Faroese, Danish|JE=English|GG=English|IM=English|AX=Swedish|SJ=Norwegian|PM=French|FK=English|SH=English|" +
    "WF=French, Wallisian|NF=English, Norfuk|CX=English|CC=English, Malay";
  var P = {}, T = {}, CODES = [];
  LANG.split("|").forEach(function (x) { var i = x.indexOf("="); T[x.slice(0, i)] = x.slice(i + 1); });
  PIC.split(";").forEach(function (r) { var p = r.split("|"); P[p[0]] = { cc: p[0], t: p[1], h: p[2], f: p[3] }; CODES.push(p[0]); });
  function src(p, w) { var f = encodeURIComponent(p.f); return "https://upload.wikimedia.org/wikipedia/commons/thumb/" + p.h.charAt(0) + "/" + p.h + "/" + f + "/" + w + "px-" + f; }
  function photo(cc) { var p = P[cc]; return p ? { img: src(p, 960), small: [src(p, 330), src(p, 250)], t: p.t, by: "Wikimedia", l: "https://commons.wikimedia.org/wiki/File:" + encodeURIComponent(p.f) } : null; }
  function flag(cc) { return /^[A-Z]{2}$/.test(cc) ? String.fromCodePoint(127397 + cc.charCodeAt(0), 127397 + cc.charCodeAt(1)) : ""; }
  window.LayoverWorld = { lang: function (cc) { return T[cc] || ""; }, photo: photo, flag: flag, count: CODES.length, show: show };
  try { drawFacts(); renderWeather(); } catch (e) {}   /* the Where next card was drawn before the languages were here */

  var box = document.getElementById("world"); if (!box) return;
  var rail = document.getElementById("worldRail"), q = document.getElementById("worldQ"), none = document.getElementById("worldNone"), play = document.getElementById("worldPlay");
  var calm = false; try { calm = matchMedia("(prefers-reduced-motion: reduce)").matches || !!(navigator.connection && navigator.connection.saveData); } catch (e) {}

  /* ---------- the sliding row ---------- */
  /* A new order every day, starting with the country of your next trip */
  function today() {
    var d = new Date(), seed = d.getFullYear() * 10000 + d.getMonth() * 100 + d.getDate(), l = CODES.slice();
    for (var i = l.length - 1; i > 0; i--) { seed = (seed + 0x6D2B79F5) | 0; var r = Math.imul(seed ^ (seed >>> 15), 1 | seed); r = (r + Math.imul(r ^ (r >>> 7), 61 | r)) ^ r; var j = Math.floor(((r ^ (r >>> 14)) >>> 0) / 4294967296 * (i + 1)), t = l[i]; l[i] = l[j]; l[j] = t; }
    var st = window.LAYOVER_STATE && window.LAYOVER_STATE(), cc = st && st.dest && st.dest.cc;
    return P[cc] ? [cc].concat(l.filter(function (c) { return c !== cc; })) : l;
  }
  var look = null;
  function draw(list) {
    rail.replaceChildren.apply(rail, list.map(function (cc) {
      var b = document.createElement("button"), p = P[cc], n = countryName(cc); b.type = "button"; b.className = "w-card"; b.dataset.cc = cc;
      b.innerHTML = '<img alt="" decoding="async"><span class="w-cap"><b></b><small></small></span>';
      b.querySelector("b").textContent = flag(cc) + " " + n; b.querySelector("small").textContent = p.t; b.setAttribute("aria-label", n + ": " + p.t);
      var img = b.firstChild; img.onload = function () { b.classList.add("in"); }; img.onerror = function () { img.onerror = null; img.src = src(p, 250); };
      return b;
    }));
    none.hidden = !!list.length; rail.hidden = !list.length; rail.scrollLeft = 0; pos = 0; dir = 1;
    if (look) look.disconnect();
    look = new IntersectionObserver(function (es) {
      es.forEach(function (e) { if (!e.isIntersecting) return; look.unobserve(e.target); e.target.firstChild.src = src(P[e.target.dataset.cc], 330); });
    }, { root: rail, rootMargin: "0px 340px" });
    Array.prototype.forEach.call(rail.children, function (b) { look.observe(b); });
  }

  /* It slides by itself while you can see it, and waits while you touch it */
  var seen = false, held = 0, paused = calm, going = false, pos = 0, dir = 1, last = 0;
  function may() { return seen && !paused && !document.hidden && !q.value && !document.getElementById("worldSheet"); }
  function step(t) {
    if (!may()) { going = false; return; }
    var dt = Math.min(60, t - last); last = t;
    if (Date.now() < held) pos = rail.scrollLeft;
    else {
      var max = rail.scrollWidth - rail.clientWidth; pos += dir * dt * .028;
      if (pos >= max) { pos = max; dir = -1; } else if (pos <= 0) { pos = 0; dir = 1; }
      rail.scrollLeft = pos;
    }
    requestAnimationFrame(step);
  }
  function go() { if (going || !may()) return; going = true; pos = rail.scrollLeft; last = performance.now(); requestAnimationFrame(step); }
  function hold(ms) { held = Date.now() + ms; }
  ["touchstart", "pointerdown"].forEach(function (e) { rail.addEventListener(e, function () { hold(6e4); }, { passive: true }); });
  ["touchend", "touchcancel", "pointerup", "pointercancel", "wheel", "keydown"].forEach(function (e) { rail.addEventListener(e, function () { hold(4000); }, { passive: true }); });
  rail.addEventListener("focusin", function () { hold(6e4); }); rail.addEventListener("focusout", function () { hold(1500); });
  document.addEventListener("visibilitychange", go);
  function button() { play.setAttribute("aria-label", paused ? "Play the slideshow" : "Pause the slideshow"); play.classList.toggle("paused", paused); }
  play.addEventListener("click", function () { paused = !paused; held = 0; button(); go(); }); button();

  /* ---------- find a country ---------- */
  q.addEventListener("input", function () {
    if (!q.value.trim()) { draw(today()); hold(1500); go(); return; }
    var l = []; findPlaces(q.value).forEach(function (d) { if (P[d.cc] && l.indexOf(d.cc) < 0) l.push(d.cc); }); draw(l);
  });

  /* ---------- one country, close up ---------- */
  function show(cc) {
    var p = photo(cc), cities = DESTS.filter(function (d) { return d.cc === cc; }); if (!p || !cities.length) return;
    var w = document.createElement("div"), back = document.activeElement; w.className = "sw-chat"; w.id = "worldSheet";
    w.innerHTML = '<div class="sheet" role="dialog" aria-modal="true" aria-labelledby="wsT" tabindex="-1"><div class="sw-chathead"><span><b id="wsT"></b><small id="wsS"></small></span><button class="btn ghost sm" type="button" data-wsclose>Close</button></div>'
      + '<div class="pc-box" id="wsP"></div><div class="chips" id="wsC" role="group" aria-label="City"></div><div class="nx-facts" id="wsF"></div><button class="btn" type="button" id="wsGo"></button></div><div class="backdrop"></div>';
    document.body.appendChild(w);
    var $ = function (s) { return w.querySelector(s); }, d;
    $("#wsT").textContent = flag(cc) + " " + countryName(cc);
    $("#wsC").hidden = cities.length < 2;
    cities.forEach(function (c, i) { var b = document.createElement("button"); b.type = "button"; b.className = "chip"; b.dataset.i = i; b.textContent = c.name; $("#wsC").appendChild(b); });
    function pick(i) {
      var c = d = cities[i];
      Array.prototype.forEach.call($("#wsC").children, function (b, j) { b.setAttribute("aria-pressed", i === j); });
      $("#wsS").textContent = c.name + (c.code ? " (" + c.code + ")" : "") + ", " + hm(c.tz) + " local time";
      $("#wsGo").textContent = "Show " + c.name + " in Where next";
      $("#wsF").innerHTML = factsHTML(c); fillWeather($("#wsF"), c);
      var r = LayoverPostcard.row($("#wsP"), { name: i ? c.name : countryName(cc), code: c.code, cc: cc }, i ? [] : [p]);
      LayoverPostcard.place(c).then(function (l) { if (d === c) r.add(l); }).catch(function () { if (d === c && i) r.add([p]); });
    }
    function close() { w.remove(); document.removeEventListener("keydown", esc); if (back && back.focus) back.focus({ preventScroll: true }); hold(1500); go(); }
    function esc(e) { if (e.key === "Escape") close(); }
    document.addEventListener("keydown", esc);
    w.addEventListener("click", function (e) {
      if (e.target.closest("[data-wsclose]") || e.target.classList.contains("backdrop")) return close();
      var b = e.target.closest("[data-i]"); if (b) return pick(+b.dataset.i);
      if (e.target.closest("#wsGo")) { close(); setDest(d); document.getElementById("nextCard").scrollIntoView({ behavior: calm ? "auto" : "smooth", block: "start" }); }
    });
    pick(0); $(".sheet").focus({ preventScroll: true });
  }
  rail.addEventListener("click", function (e) { var b = e.target.closest("[data-cc]"); if (b) show(b.dataset.cc); });

  /* Nothing is loaded until the row is about to come into view */
  var built = false;
  new IntersectionObserver(function (es) {
    seen = es[es.length - 1].isIntersecting;
    if (seen && !built) { built = true; draw(today()); }
    go();
  }, { rootMargin: "120px 0px" }).observe(box);
})();
