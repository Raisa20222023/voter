export interface DistrictInfo {
  name: string;
  division: string;
}

export interface SeatInfo {
  id: string;
  label: string;
  district: string;
  division: string;
}

export interface DirectoryData {
  divisions: string[];
  districts: DistrictInfo[];
  seats: SeatInfo[];
  readyIds: string[];
}

export const BANGLADESH_DIRECTORY: DirectoryData = {
  "divisions": [
    "খুলনা",
    "চট্টগ্রাম",
    "ঢাকা",
    "বরিশাল",
    "ময়মনসিংহ",
    "রংপুর",
    "রাজশাহী",
    "সিলেট"
  ],
  "districts": [
    {
      "name": "কক্সবাজার",
      "division": "চট্টগ্রাম"
    },
    {
      "name": "কিশোরগঞ্জ",
      "division": "ঢাকা"
    },
    {
      "name": "কুড়িগ্রাম",
      "division": "রংপুর"
    },
    {
      "name": "কুমিল্লা",
      "division": "চট্টগ্রাম"
    },
    {
      "name": "কুষ্টিয়া",
      "division": "খুলনা"
    },
    {
      "name": "খাগড়াছড়ি",
      "division": "চট্টগ্রাম"
    },
    {
      "name": "খুলনা",
      "division": "খুলনা"
    },
    {
      "name": "গাইবান্ধা",
      "division": "রংপুর"
    },
    {
      "name": "গাজীপুর",
      "division": "ঢাকা"
    },
    {
      "name": "গোপালগঞ্জ",
      "division": "ঢাকা"
    },
    {
      "name": "চট্টগ্রাম",
      "division": "চট্টগ্রাম"
    },
    {
      "name": "চাঁদপুর",
      "division": "চট্টগ্রাম"
    },
    {
      "name": "চাঁপাইনবাবগঞ্জ",
      "division": "রাজশাহী"
    },
    {
      "name": "চুয়াডাঙ্গা",
      "division": "খুলনা"
    },
    {
      "name": "জয়পুরহাট",
      "division": "রাজশাহী"
    },
    {
      "name": "জামালপুর",
      "division": "ময়মনসিংহ"
    },
    {
      "name": "ঝালকাঠি",
      "division": "বরিশাল"
    },
    {
      "name": "ঝিনাইদহ",
      "division": "খুলনা"
    },
    {
      "name": "টাঙ্গাইল",
      "division": "ঢাকা"
    },
    {
      "name": "ঠাকুরগাঁও",
      "division": "রংপুর"
    },
    {
      "name": "ঢাকা",
      "division": "ঢাকা"
    },
    {
      "name": "দিনাজপুর",
      "division": "রংপুর"
    },
    {
      "name": "নওগাঁ",
      "division": "রাজশাহী"
    },
    {
      "name": "নড়াইল",
      "division": "খুলনা"
    },
    {
      "name": "নরসিংদী",
      "division": "ঢাকা"
    },
    {
      "name": "নাটোর",
      "division": "রাজশাহী"
    },
    {
      "name": "নারায়ণগঞ্জ",
      "division": "ঢাকা"
    },
    {
      "name": "নীলফামারী",
      "division": "রংপুর"
    },
    {
      "name": "নেত্রকোনা",
      "division": "ময়মনসিংহ"
    },
    {
      "name": "নোয়াখালী",
      "division": "চট্টগ্রাম"
    },
    {
      "name": "পঞ্চগড়",
      "division": "রংপুর"
    },
    {
      "name": "পটুয়াখালী",
      "division": "বরিশাল"
    },
    {
      "name": "পাবনা",
      "division": "রাজশাহী"
    },
    {
      "name": "পিরোজপুর",
      "division": "বরিশাল"
    },
    {
      "name": "ফরিদপুর",
      "division": "ঢাকা"
    },
    {
      "name": "ফেনী",
      "division": "চট্টগ্রাম"
    },
    {
      "name": "বগুড়া",
      "division": "রাজশাহী"
    },
    {
      "name": "বরগুনা",
      "division": "বরিশাল"
    },
    {
      "name": "বরিশাল",
      "division": "বরিশাল"
    },
    {
      "name": "বাগেরহাট",
      "division": "খুলনা"
    },
    {
      "name": "বান্দরবান",
      "division": "চট্টগ্রাম"
    },
    {
      "name": "ব্রাহ্মণবাড়িয়া",
      "division": "চট্টগ্রাম"
    },
    {
      "name": "ভোলা",
      "division": "বরিশাল"
    },
    {
      "name": "ময়মনসিংহ",
      "division": "ময়মনসিংহ"
    },
    {
      "name": "মাগুরা",
      "division": "খুলনা"
    },
    {
      "name": "মাদারীপুর",
      "division": "ঢাকা"
    },
    {
      "name": "মানিকগঞ্জ",
      "division": "ঢাকা"
    },
    {
      "name": "মুন্সীগঞ্জ",
      "division": "ঢাকা"
    },
    {
      "name": "মেহেরপুর",
      "division": "খুলনা"
    },
    {
      "name": "মৌলভীবাজার",
      "division": "সিলেট"
    },
    {
      "name": "যশোর",
      "division": "খুলনা"
    },
    {
      "name": "রংপুর",
      "division": "রংপুর"
    },
    {
      "name": "রাঙ্গামাটি",
      "division": "চট্টগ্রাম"
    },
    {
      "name": "রাজবাড়ী",
      "division": "ঢাকা"
    },
    {
      "name": "রাজশাহী",
      "division": "রাজশাহী"
    },
    {
      "name": "লক্ষ্মীপুর",
      "division": "চট্টগ্রাম"
    },
    {
      "name": "লালমনিরহাট",
      "division": "রংপুর"
    },
    {
      "name": "শরীয়তপুর",
      "division": "ঢাকা"
    },
    {
      "name": "শেরপুর",
      "division": "ময়মনসিংহ"
    },
    {
      "name": "সাতক্ষীরা",
      "division": "খুলনা"
    },
    {
      "name": "সিরাজগঞ্জ",
      "division": "রাজশাহী"
    },
    {
      "name": "সিলেট",
      "division": "সিলেট"
    },
    {
      "name": "সুনামগঞ্জ",
      "division": "সিলেট"
    },
    {
      "name": "হবিগঞ্জ",
      "division": "সিলেট"
    }
  ],
  "seats": [
    {
      "id": "b3e5b8955f908d",
      "label": "কক্সবাজার-১",
      "district": "কক্সবাজার",
      "division": "চট্টগ্রাম"
    },
    {
      "id": "e01f71866f28f5",
      "label": "কক্সবাজার-২",
      "district": "কক্সবাজার",
      "division": "চট্টগ্রাম"
    },
    {
      "id": "1ae0a45e18c9ca",
      "label": "কক্সবাজার-৩",
      "district": "কক্সবাজার",
      "division": "চট্টগ্রাম"
    },
    {
      "id": "b7b4f432bb504d",
      "label": "কক্সবাজার-৪",
      "district": "কক্সবাজার",
      "division": "চট্টগ্রাম"
    },
    {
      "id": "62f90bdfa7ac5a",
      "label": "কিশোরগঞ্জ-১",
      "district": "কিশোরগঞ্জ",
      "division": "ঢাকা"
    },
    {
      "id": "712cff8627b976",
      "label": "কিশোরগঞ্জ-২",
      "district": "কিশোরগঞ্জ",
      "division": "ঢাকা"
    },
    {
      "id": "043564cfc886ac",
      "label": "কিশোরগঞ্জ-৩",
      "district": "কিশোরগঞ্জ",
      "division": "ঢাকা"
    },
    {
      "id": "92dea2187dedac",
      "label": "কিশোরগঞ্জ-৪",
      "district": "কিশোরগঞ্জ",
      "division": "ঢাকা"
    },
    {
      "id": "34c5e4dce5794e",
      "label": "কিশোরগঞ্জ-৫",
      "district": "কিশোরগঞ্জ",
      "division": "ঢাকা"
    },
    {
      "id": "abbe759313a7f1",
      "label": "কুড়িগ্রাম-১",
      "district": "কুড়িগ্রাম",
      "division": "রংপুর"
    },
    {
      "id": "c0d17669c69874",
      "label": "কুড়িগ্রাম-২",
      "district": "কুড়িগ্রাম",
      "division": "রংপুর"
    },
    {
      "id": "75706d235f21e3",
      "label": "কুড়িগ্রাম-৩",
      "district": "কুড়িগ্রাম",
      "division": "রংপুর"
    },
    {
      "id": "d5b927bef5ffa8",
      "label": "কুড়িগ্রাম-৪",
      "district": "কুড়িগ্রাম",
      "division": "রংপুর"
    },
    {
      "id": "818b90b4925aa3",
      "label": "কুমিল্লা-১",
      "district": "কুমিল্লা",
      "division": "চট্টগ্রাম"
    },
    {
      "id": "670552a31d09ba",
      "label": "কুমিল্লা-২",
      "district": "কুমিল্লা",
      "division": "চট্টগ্রাম"
    },
    {
      "id": "494802114d1378",
      "label": "কুমিল্লা-৩",
      "district": "কুমিল্লা",
      "division": "চট্টগ্রাম"
    },
    {
      "id": "e98278fb0e7a32",
      "label": "কুমিল্লা-৪",
      "district": "কুমিল্লা",
      "division": "চট্টগ্রাম"
    },
    {
      "id": "eff6344b684b18",
      "label": "কুমিল্লা-৫",
      "district": "কুমিল্লা",
      "division": "চট্টগ্রাম"
    },
    {
      "id": "db04302539ab02",
      "label": "কুমিল্লা-৬",
      "district": "কুমিল্লা",
      "division": "চট্টগ্রাম"
    },
    {
      "id": "29271cf498765e",
      "label": "কুমিল্লা-৭",
      "district": "কুমিল্লা",
      "division": "চট্টগ্রাম"
    },
    {
      "id": "b8fad0fa394a8f",
      "label": "কুমিল্লা-৮",
      "district": "কুমিল্লা",
      "division": "চট্টগ্রাম"
    },
    {
      "id": "2224384aa00f0a",
      "label": "কুমিল্লা-৯",
      "district": "কুমিল্লা",
      "division": "চট্টগ্রাম"
    },
    {
      "id": "9f6e90414a1781",
      "label": "কুমিল্লা-১০",
      "district": "কুমিল্লা",
      "division": "চট্টগ্রাম"
    },
    {
      "id": "ab96556e5c2574",
      "label": "কুমিল্লা-১১",
      "district": "কুমিল্লা",
      "division": "চট্টগ্রাম"
    },
    {
      "id": "770f2cf132ad69",
      "label": "কুষ্টিয়া-১",
      "district": "কুষ্টিয়া",
      "division": "খুলনা"
    },
    {
      "id": "23e7c310573525",
      "label": "কুষ্টিয়া-২",
      "district": "কুষ্টিয়া",
      "division": "খুলনা"
    },
    {
      "id": "6b79bfa7e35b8f",
      "label": "কুষ্টিয়া-৩",
      "district": "কুষ্টিয়া",
      "division": "খুলনা"
    },
    {
      "id": "60b6db323b9a0a",
      "label": "কুষ্টিয়া-৪",
      "district": "কুষ্টিয়া",
      "division": "খুলনা"
    },
    {
      "id": "bd76e7112e3402",
      "label": "খাগড়াছড়ি",
      "district": "খাগড়াছড়ি",
      "division": "চট্টগ্রাম"
    },
    {
      "id": "90eee1d575ba93",
      "label": "খুলনা-১",
      "district": "খুলনা",
      "division": "খুলনা"
    },
    {
      "id": "6bc75f0999314d",
      "label": "খুলনা-২",
      "district": "খুলনা",
      "division": "খুলনা"
    },
    {
      "id": "987e6309cd247c",
      "label": "খুলনা-৩",
      "district": "খুলনা",
      "division": "খুলনা"
    },
    {
      "id": "4bd9b1185ecdcd",
      "label": "খুলনা-৪",
      "district": "খুলনা",
      "division": "খুলনা"
    },
    {
      "id": "3a650c85084db8",
      "label": "খুলনা-৫",
      "district": "খুলনা",
      "division": "খুলনা"
    },
    {
      "id": "f822c27d44e30f",
      "label": "খুলনা-৬",
      "district": "খুলনা",
      "division": "খুলনা"
    },
    {
      "id": "23f8c359e4b625",
      "label": "গাইবান্ধা-১",
      "district": "গাইবান্ধা",
      "division": "রংপুর"
    },
    {
      "id": "a67d264b8e7132",
      "label": "গাইবান্ধা-২",
      "district": "গাইবান্ধা",
      "division": "রংপুর"
    },
    {
      "id": "db5a4ee4a04902",
      "label": "গাইবান্ধা-৩",
      "district": "গাইবান্ধা",
      "division": "রংপুর"
    },
    {
      "id": "b76d46838eb4fb",
      "label": "গাইবান্ধা-৪",
      "district": "গাইবান্ধা",
      "division": "রংপুর"
    },
    {
      "id": "49124210d1737e",
      "label": "গাইবান্ধা-৫",
      "district": "গাইবান্ধা",
      "division": "রংপুর"
    },
    {
      "id": "8eaef37b801edf",
      "label": "গাজীপুর-১",
      "district": "গাজীপুর",
      "division": "ঢাকা"
    },
    {
      "id": "30ad0fbe74d67d",
      "label": "গাজীপুর-২",
      "district": "গাজীপুর",
      "division": "ঢাকা"
    },
    {
      "id": "e1742a3b5ecff0",
      "label": "গাজীপুর-৩",
      "district": "গাজীপুর",
      "division": "ঢাকা"
    },
    {
      "id": "344523d6ed72dd",
      "label": "গাজীপুর-৪",
      "district": "গাজীপুর",
      "division": "ঢাকা"
    },
    {
      "id": "26c5bcaca71315",
      "label": "গাজীপুর-৫",
      "district": "গাজীপুর",
      "division": "ঢাকা"
    },
    {
      "id": "ad643a813dc54f",
      "label": "গোপালগঞ্জ-১",
      "district": "গোপালগঞ্জ",
      "division": "ঢাকা"
    },
    {
      "id": "bcfad2c60285d5",
      "label": "গোপালগঞ্জ-২",
      "district": "গোপালগঞ্জ",
      "division": "ঢাকা"
    },
    {
      "id": "ed093ac768c92d",
      "label": "গোপালগঞ্জ-৩",
      "district": "গোপালগঞ্জ",
      "division": "ঢাকা"
    },
    {
      "id": "5f6150670249a0",
      "label": "চট্টগ্রাম-১",
      "district": "চট্টগ্রাম",
      "division": "চট্টগ্রাম"
    },
    {
      "id": "0cf66ad5c0d0f5",
      "label": "চট্টগ্রাম-২",
      "district": "চট্টগ্রাম",
      "division": "চট্টগ্রাম"
    },
    {
      "id": "0f943fbca51a47",
      "label": "চট্টগ্রাম-৩",
      "district": "চট্টগ্রাম",
      "division": "চট্টগ্রাম"
    },
    {
      "id": "e58fa63a3512cd",
      "label": "চট্টগ্রাম-৪",
      "district": "চট্টগ্রাম",
      "division": "চট্টগ্রাম"
    },
    {
      "id": "0fabc0fe19d6ca",
      "label": "চট্টগ্রাম-৫",
      "district": "চট্টগ্রাম",
      "division": "চট্টগ্রাম"
    },
    {
      "id": "c3fafa9c9ed8f6",
      "label": "চট্টগ্রাম-৬",
      "district": "চট্টগ্রাম",
      "division": "চট্টগ্রাম"
    },
    {
      "id": "c64fae040d70e8",
      "label": "চট্টগ্রাম-৭",
      "district": "চট্টগ্রাম",
      "division": "চট্টগ্রাম"
    },
    {
      "id": "2bcc43c03c10ab",
      "label": "চট্টগ্রাম-৮",
      "district": "চট্টগ্রাম",
      "division": "চট্টগ্রাম"
    },
    {
      "id": "3cd8deaa0cff1d",
      "label": "চট্টগ্রাম-৯",
      "district": "চট্টগ্রাম",
      "division": "চট্টগ্রাম"
    },
    {
      "id": "9afff1b4c416c4",
      "label": "চট্টগ্রাম-১০",
      "district": "চট্টগ্রাম",
      "division": "চট্টগ্রাম"
    },
    {
      "id": "23b25959a66dc4",
      "label": "চট্টগ্রাম-১১",
      "district": "চট্টগ্রাম",
      "division": "চট্টগ্রাম"
    },
    {
      "id": "747282f3f1d9ab",
      "label": "চট্টগ্রাম-১২",
      "district": "চট্টগ্রাম",
      "division": "চট্টগ্রাম"
    },
    {
      "id": "c4795a561a5ba6",
      "label": "চট্টগ্রাম-১৩",
      "district": "চট্টগ্রাম",
      "division": "চট্টগ্রাম"
    },
    {
      "id": "7f73e5afbf28c0",
      "label": "চট্টগ্রাম-১৪",
      "district": "চট্টগ্রাম",
      "division": "চট্টগ্রাম"
    },
    {
      "id": "218c8de7efc49b",
      "label": "চট্টগ্রাম-১৫",
      "district": "চট্টগ্রাম",
      "division": "চট্টগ্রাম"
    },
    {
      "id": "1e435c013656fa",
      "label": "চট্টগ্রাম-১৬",
      "district": "চট্টগ্রাম",
      "division": "চট্টগ্রাম"
    },
    {
      "id": "f73687d95f97c2",
      "label": "চাঁদপুর-১",
      "district": "চাঁদপুর",
      "division": "চট্টগ্রাম"
    },
    {
      "id": "89674143c86ff0",
      "label": "চাঁদপুর-২",
      "district": "চাঁদপুর",
      "division": "চট্টগ্রাম"
    },
    {
      "id": "beb45ad0e8d56b",
      "label": "চাঁদপুর-৩",
      "district": "চাঁদপুর",
      "division": "চট্টগ্রাম"
    },
    {
      "id": "2a1359f8e55c2e",
      "label": "চাঁদপুর-৪",
      "district": "চাঁদপুর",
      "division": "চট্টগ্রাম"
    },
    {
      "id": "d8444b4c5fbf09",
      "label": "চাঁদপুর-৫",
      "district": "চাঁদপুর",
      "division": "চট্টগ্রাম"
    },
    {
      "id": "9d80f60ecbcbbf",
      "label": "চাঁপাইনবাবগঞ্জ-১",
      "district": "চাঁপাইনবাবগঞ্জ",
      "division": "রাজশাহী"
    },
    {
      "id": "162567d128e3b4",
      "label": "চাঁপাইনবাবগঞ্জ-২",
      "district": "চাঁপাইনবাবগঞ্জ",
      "division": "রাজশাহী"
    },
    {
      "id": "71a92f27e43808",
      "label": "চাঁপাইনবাবগঞ্জ-৩",
      "district": "চাঁপাইনবাবগঞ্জ",
      "division": "রাজশাহী"
    },
    {
      "id": "43af6ac080371c",
      "label": "চুয়াডাঙ্গা-১",
      "district": "চুয়াডাঙ্গা",
      "division": "খুলনা"
    },
    {
      "id": "0a728030d61767",
      "label": "চুয়াডাঙ্গা-২",
      "district": "চুয়াডাঙ্গা",
      "division": "খুলনা"
    },
    {
      "id": "99a2483f089d80",
      "label": "জয়পুরহাট-১",
      "district": "জয়পুরহাট",
      "division": "রাজশাহী"
    },
    {
      "id": "dd557d1a2eaa62",
      "label": "জয়পুরহাট-২",
      "district": "জয়পুরহাট",
      "division": "রাজশাহী"
    },
    {
      "id": "dd8b02216c380a",
      "label": "জামালপুর-১",
      "district": "জামালপুর",
      "division": "ময়মনসিংহ"
    },
    {
      "id": "51dbe3ceb5a710",
      "label": "জামালপুর-২",
      "district": "জামালপুর",
      "division": "ময়মনসিংহ"
    },
    {
      "id": "118f820d9714b3",
      "label": "জামালপুর-৩",
      "district": "জামালপুর",
      "division": "ময়মনসিংহ"
    },
    {
      "id": "6e82d903469d66",
      "label": "জামালপুর-৪",
      "district": "জামালপুর",
      "division": "ময়মনসিংহ"
    },
    {
      "id": "c1baa6490934f9",
      "label": "জামালপুর-৫",
      "district": "জামালপুর",
      "division": "ময়মনসিংহ"
    },
    {
      "id": "22134057d98cdd",
      "label": "ঝালকাঠি-১",
      "district": "ঝালকাঠি",
      "division": "বরিশাল"
    },
    {
      "id": "b9d8a6c2bf1ae6",
      "label": "ঝালকাঠি-২",
      "district": "ঝালকাঠি",
      "division": "বরিশাল"
    },
    {
      "id": "99b1b924ac0dfb",
      "label": "ঝিনাইদহ-১",
      "district": "ঝিনাইদহ",
      "division": "খুলনা"
    },
    {
      "id": "f5a0d60d8d952e",
      "label": "ঝিনাইদহ-২",
      "district": "ঝিনাইদহ",
      "division": "খুলনা"
    },
    {
      "id": "5afb43dc1e3137",
      "label": "ঝিনাইদহ-৩",
      "district": "ঝিনাইদহ",
      "division": "খুলনা"
    },
    {
      "id": "941ffa1b51ad0a",
      "label": "ঝিনাইদহ-৪",
      "district": "ঝিনাইদহ",
      "division": "খুলনা"
    },
    {
      "id": "ec73eb7765e438",
      "label": "টাঙ্গাইল-১",
      "district": "টাঙ্গাইল",
      "division": "ঢাকা"
    },
    {
      "id": "088c807e75df8d",
      "label": "টাঙ্গাইল-২",
      "district": "টাঙ্গাইল",
      "division": "ঢাকা"
    },
    {
      "id": "234ed3cee3a2d2",
      "label": "টাঙ্গাইল-৩",
      "district": "টাঙ্গাইল",
      "division": "ঢাকা"
    },
    {
      "id": "cad084b62d1a37",
      "label": "টাঙ্গাইল-৪",
      "district": "টাঙ্গাইল",
      "division": "ঢাকা"
    },
    {
      "id": "ba611fce67c3d3",
      "label": "টাঙ্গাইল-৫",
      "district": "টাঙ্গাইল",
      "division": "ঢাকা"
    },
    {
      "id": "06e80edd425abe",
      "label": "টাঙ্গাইল-৬",
      "district": "টাঙ্গাইল",
      "division": "ঢাকা"
    },
    {
      "id": "2410de3df6a6c9",
      "label": "টাঙ্গাইল-৭",
      "district": "টাঙ্গাইল",
      "division": "ঢাকা"
    },
    {
      "id": "e4460557b732e2",
      "label": "টাঙ্গাইল-৮",
      "district": "টাঙ্গাইল",
      "division": "ঢাকা"
    },
    {
      "id": "61121e76266721",
      "label": "ঠাকুরগাঁও-১",
      "district": "ঠাকুরগাঁও",
      "division": "রংপুর"
    },
    {
      "id": "970e807c367cda",
      "label": "ঠাকুরগাঁও-২",
      "district": "ঠাকুরগাঁও",
      "division": "রংপুর"
    },
    {
      "id": "d0e62a47175002",
      "label": "ঠাকুরগাঁও-৩",
      "district": "ঠাকুরগাঁও",
      "division": "রংপুর"
    },
    {
      "id": "3209bacb417062",
      "label": "ঢাকা-১",
      "district": "ঢাকা",
      "division": "ঢাকা"
    },
    {
      "id": "bd7ac76f08fee7",
      "label": "ঢাকা-২",
      "district": "ঢাকা",
      "division": "ঢাকা"
    },
    {
      "id": "dc9e7135fe2271",
      "label": "ঢাকা-৩",
      "district": "ঢাকা",
      "division": "ঢাকা"
    },
    {
      "id": "f8b467e9d4682c",
      "label": "ঢাকা-৪",
      "district": "ঢাকা",
      "division": "ঢাকা"
    },
    {
      "id": "05ddd5d194c04a",
      "label": "ঢাকা-৫",
      "district": "ঢাকা",
      "division": "ঢাকা"
    },
    {
      "id": "57e593af97cbbb",
      "label": "ঢাকা-৬",
      "district": "ঢাকা",
      "division": "ঢাকা"
    },
    {
      "id": "820960fe576c87",
      "label": "ঢাকা-৭",
      "district": "ঢাকা",
      "division": "ঢাকা"
    },
    {
      "id": "6d47ab5d60b7a5",
      "label": "ঢাকা-৮",
      "district": "ঢাকা",
      "division": "ঢাকা"
    },
    {
      "id": "650e38b7051558",
      "label": "ঢাকা-৯",
      "district": "ঢাকা",
      "division": "ঢাকা"
    },
    {
      "id": "b770d247f7c0d0",
      "label": "ঢাকা-১০",
      "district": "ঢাকা",
      "division": "ঢাকা"
    },
    {
      "id": "66c682101a04b4",
      "label": "ঢাকা-১১",
      "district": "ঢাকা",
      "division": "ঢাকা"
    },
    {
      "id": "bf55e1d996cd4c",
      "label": "ঢাকা-১২",
      "district": "ঢাকা",
      "division": "ঢাকা"
    },
    {
      "id": "d079265ca9a5ff",
      "label": "ঢাকা-১৩",
      "district": "ঢাকা",
      "division": "ঢাকা"
    },
    {
      "id": "d0369463a00ff4",
      "label": "ঢাকা-১৪",
      "district": "ঢাকা",
      "division": "ঢাকা"
    },
    {
      "id": "0a02d0df19eabf",
      "label": "ঢাকা-১৫",
      "district": "ঢাকা",
      "division": "ঢাকা"
    },
    {
      "id": "a8b19983faa659",
      "label": "ঢাকা-১৬",
      "district": "ঢাকা",
      "division": "ঢাকা"
    },
    {
      "id": "4820eb785f1363",
      "label": "ঢাকা-১৭",
      "district": "ঢাকা",
      "division": "ঢাকা"
    },
    {
      "id": "ccf0a17ef919a5",
      "label": "ঢাকা-১৮",
      "district": "ঢাকা",
      "division": "ঢাকা"
    },
    {
      "id": "575d28c1cbd83c",
      "label": "ঢাকা-১৯",
      "district": "ঢাকা",
      "division": "ঢাকা"
    },
    {
      "id": "a9632cb3eedd4f",
      "label": "ঢাকা-২০",
      "district": "ঢাকা",
      "division": "ঢাকা"
    },
    {
      "id": "be019d273d7bcf",
      "label": "দিনাজপুর-১",
      "district": "দিনাজপুর",
      "division": "রংপুর"
    },
    {
      "id": "df5e44439e7592",
      "label": "দিনাজপুর-২",
      "district": "দিনাজপুর",
      "division": "রংপুর"
    },
    {
      "id": "fd6d029211bf61",
      "label": "দিনাজপুর-৩",
      "district": "দিনাজপুর",
      "division": "রংপুর"
    },
    {
      "id": "eed90e09edf286",
      "label": "দিনাজপুর-৪",
      "district": "দিনাজপুর",
      "division": "রংপুর"
    },
    {
      "id": "9f4c93fb934704",
      "label": "দিনাজপুর-৫",
      "district": "দিনাজপুর",
      "division": "রংপুর"
    },
    {
      "id": "4d097ad3a2beb3",
      "label": "দিনাজপুর-৬",
      "district": "দিনাজপুর",
      "division": "রংপুর"
    },
    {
      "id": "b4e68d063feb82",
      "label": "নওগাঁ-১",
      "district": "নওগাঁ",
      "division": "রাজশাহী"
    },
    {
      "id": "7e5625871bd2de",
      "label": "নওগাঁ-২",
      "district": "নওগাঁ",
      "division": "রাজশাহী"
    },
    {
      "id": "13d6d741b97867",
      "label": "নওগাঁ-৩",
      "district": "নওগাঁ",
      "division": "রাজশাহী"
    },
    {
      "id": "5220c578f97f72",
      "label": "নওগাঁ-৪",
      "district": "নওগাঁ",
      "division": "রাজশাহী"
    },
    {
      "id": "eb1a47e1b9064f",
      "label": "নওগাঁ-৫",
      "district": "নওগাঁ",
      "division": "রাজশাহী"
    },
    {
      "id": "ca0f28af469603",
      "label": "নওগাঁ-৬",
      "district": "নওগাঁ",
      "division": "রাজশাহী"
    },
    {
      "id": "65096c5a5af466",
      "label": "নড়াইল-১",
      "district": "নড়াইল",
      "division": "খুলনা"
    },
    {
      "id": "07d9fac7ec3fd5",
      "label": "নড়াইল-২",
      "district": "নড়াইল",
      "division": "খুলনা"
    },
    {
      "id": "9f370634aee96d",
      "label": "নড়াইল-৪",
      "district": "নড়াইল",
      "division": "খুলনা"
    },
    {
      "id": "a6b0c19b1ce017",
      "label": "নরসিংদী-২",
      "district": "নরসিংদী",
      "division": "ঢাকা"
    },
    {
      "id": "fd7d412d53be7a",
      "label": "নরসিংদী-৩",
      "district": "নরসিংদী",
      "division": "ঢাকা"
    },
    {
      "id": "81b528743d7b76",
      "label": "নরসিংদী-৪",
      "district": "নরসিংদী",
      "division": "ঢাকা"
    },
    {
      "id": "b020dfe4351f81",
      "label": "নাটোর-১",
      "district": "নাটোর",
      "division": "রাজশাহী"
    },
    {
      "id": "bbbe01850a4712",
      "label": "নাটোর-২",
      "district": "নাটোর",
      "division": "রাজশাহী"
    },
    {
      "id": "37ccd5d97a2416",
      "label": "নাটোর-৩",
      "district": "নাটোর",
      "division": "রাজশাহী"
    },
    {
      "id": "2fa3acecec198b",
      "label": "নাটোর-৪",
      "district": "নাটোর",
      "division": "রাজশাহী"
    },
    {
      "id": "cc796c15341a19",
      "label": "নারায়ণগঞ্জ-১",
      "district": "নারায়ণগঞ্জ",
      "division": "ঢাকা"
    },
    {
      "id": "082f3ce5584bd5",
      "label": "নারায়ণগঞ্জ-২",
      "district": "নারায়ণগঞ্জ",
      "division": "ঢাকা"
    },
    {
      "id": "aa8792cb1c3a2a",
      "label": "নারায়ণগঞ্জ-৩",
      "district": "নারায়ণগঞ্জ",
      "division": "ঢাকা"
    },
    {
      "id": "3a6cd65343977b",
      "label": "নারায়ণগঞ্জ-৪",
      "district": "নারায়ণগঞ্জ",
      "division": "ঢাকা"
    },
    {
      "id": "513106ca7568c5",
      "label": "নারায়ণগঞ্জ-৫",
      "district": "নারায়ণগঞ্জ",
      "division": "ঢাকা"
    },
    {
      "id": "b071289d1d23f2",
      "label": "নীলফামারী-১",
      "district": "নীলফামারী",
      "division": "রংপুর"
    },
    {
      "id": "e06ad4588cf176",
      "label": "নীলফামারী-২",
      "district": "নীলফামারী",
      "division": "রংপুর"
    },
    {
      "id": "4e59c801325818",
      "label": "নীলফামারী-৩",
      "district": "নীলফামারী",
      "division": "রংপুর"
    },
    {
      "id": "117c4af3fd41a5",
      "label": "নীলফামারী-৪",
      "district": "নীলফামারী",
      "division": "রংপুর"
    },
    {
      "id": "2a504d4db41e65",
      "label": "নেত্রকোনা-১",
      "district": "নেত্রকোনা",
      "division": "ময়মনসিংহ"
    },
    {
      "id": "316232372f8e7f",
      "label": "নেত্রকোনা-২",
      "district": "নেত্রকোনা",
      "division": "ময়মনসিংহ"
    },
    {
      "id": "faf761bf16c453",
      "label": "নেত্রকোনা-৩",
      "district": "নেত্রকোনা",
      "division": "ময়মনসিংহ"
    },
    {
      "id": "af53f92b08e07b",
      "label": "নেত্রকোনা-৪",
      "district": "নেত্রকোনা",
      "division": "ময়মনসিংহ"
    },
    {
      "id": "d2a4f728cd4233",
      "label": "নেত্রকোনা-৫",
      "district": "নেত্রকোনা",
      "division": "ময়মনসিংহ"
    },
    {
      "id": "5fe34688572842",
      "label": "নোয়াখালী-১",
      "district": "নোয়াখালী",
      "division": "চট্টগ্রাম"
    },
    {
      "id": "efcfe8d9cc3949",
      "label": "নোয়াখালী-২",
      "district": "নোয়াখালী",
      "division": "চট্টগ্রাম"
    },
    {
      "id": "6323c3a2b21f73",
      "label": "নোয়াখালী-৩",
      "district": "নোয়াখালী",
      "division": "চট্টগ্রাম"
    },
    {
      "id": "8fba9d043097e6",
      "label": "নোয়াখালী-৪",
      "district": "নোয়াখালী",
      "division": "চট্টগ্রাম"
    },
    {
      "id": "ef47a9e9042619",
      "label": "নোয়াখালী-৫",
      "district": "নোয়াখালী",
      "division": "চট্টগ্রাম"
    },
    {
      "id": "ff261945340c65",
      "label": "নোয়াখালী-৬",
      "district": "নোয়াখালী",
      "division": "চট্টগ্রাম"
    },
    {
      "id": "0a43d28fd9f1f3",
      "label": "পঞ্চগড়-১",
      "district": "পঞ্চগড়",
      "division": "রংপুর"
    },
    {
      "id": "ce7bdbad7e0751",
      "label": "পঞ্চগড়-২",
      "district": "পঞ্চগড়",
      "division": "রংপুর"
    },
    {
      "id": "2835defd1bb378",
      "label": "পটুয়াখালী-১",
      "district": "পটুয়াখালী",
      "division": "বরিশাল"
    },
    {
      "id": "311c0100aad637",
      "label": "পটুয়াখালী-২",
      "district": "পটুয়াখালী",
      "division": "বরিশাল"
    },
    {
      "id": "6bcfb71af6da2d",
      "label": "পটুয়াখালী-৩",
      "district": "পটুয়াখালী",
      "division": "বরিশাল"
    },
    {
      "id": "b33caac01cbc77",
      "label": "পটুয়াখালী-৪",
      "district": "পটুয়াখালী",
      "division": "বরিশাল"
    },
    {
      "id": "9d99145aa2dc8a",
      "label": "পাবনা-১",
      "district": "পাবনা",
      "division": "রাজশাহী"
    },
    {
      "id": "4ab4aed46da321",
      "label": "পাবনা-২",
      "district": "পাবনা",
      "division": "রাজশাহী"
    },
    {
      "id": "ff3a7c962318cb",
      "label": "পাবনা-৩",
      "district": "পাবনা",
      "division": "রাজশাহী"
    },
    {
      "id": "cda87d87128267",
      "label": "পাবনা-৪",
      "district": "পাবনা",
      "division": "রাজশাহী"
    },
    {
      "id": "7560dfdaf464c5",
      "label": "পাবনা-৫",
      "district": "পাবনা",
      "division": "রাজশাহী"
    },
    {
      "id": "6da821a34f8e3d",
      "label": "পিরোজপুর-১",
      "district": "পিরোজপুর",
      "division": "বরিশাল"
    },
    {
      "id": "fa5887592bb58e",
      "label": "পিরোজপুর-২",
      "district": "পিরোজপুর",
      "division": "বরিশাল"
    },
    {
      "id": "5b91ed4668d81d",
      "label": "পিরোজপুর-৩",
      "district": "পিরোজপুর",
      "division": "বরিশাল"
    },
    {
      "id": "29dce0b329843d",
      "label": "ফরিদপুর-১",
      "district": "ফরিদপুর",
      "division": "ঢাকা"
    },
    {
      "id": "ad59d7d99fac5c",
      "label": "ফরিদপুর-২",
      "district": "ফরিদপুর",
      "division": "ঢাকা"
    },
    {
      "id": "2972e9b64ceeb1",
      "label": "ফরিদপুর-৩",
      "district": "ফরিদপুর",
      "division": "ঢাকা"
    },
    {
      "id": "9a435d9763c378",
      "label": "ফরিদপুর-৪",
      "district": "ফরিদপুর",
      "division": "ঢাকা"
    },
    {
      "id": "7764e6881bc7be",
      "label": "ফেনী-১",
      "district": "ফেনী",
      "division": "চট্টগ্রাম"
    },
    {
      "id": "e6c19601ec6960",
      "label": "ফেনী-২",
      "district": "ফেনী",
      "division": "চট্টগ্রাম"
    },
    {
      "id": "a3ab5fbbc36fd1",
      "label": "ফেনী-৩",
      "district": "ফেনী",
      "division": "চট্টগ্রাম"
    },
    {
      "id": "7924b29b9ff63e",
      "label": "বগুড়া-১",
      "district": "বগুড়া",
      "division": "রাজশাহী"
    },
    {
      "id": "04b58588426e4e",
      "label": "বগুড়া-২",
      "district": "বগুড়া",
      "division": "রাজশাহী"
    },
    {
      "id": "32e2e7d8ed3e3c",
      "label": "বগুড়া-৩",
      "district": "বগুড়া",
      "division": "রাজশাহী"
    },
    {
      "id": "f3ef98a9560f3c",
      "label": "বগুড়া-৪",
      "district": "বগুড়া",
      "division": "রাজশাহী"
    },
    {
      "id": "05244196592904",
      "label": "বগুড়া-৫",
      "district": "বগুড়া",
      "division": "রাজশাহী"
    },
    {
      "id": "13f7b6af73f112",
      "label": "বগুড়া-৬",
      "district": "বগুড়া",
      "division": "রাজশাহী"
    },
    {
      "id": "976c427ab13c4a",
      "label": "বগুড়া-৭",
      "district": "বগুড়া",
      "division": "রাজশাহী"
    },
    {
      "id": "077e79be96dc39",
      "label": "বরগুনা-১",
      "district": "বরগুনা",
      "division": "বরিশাল"
    },
    {
      "id": "9c15540182efef",
      "label": "বরগুনা-২",
      "district": "বরগুনা",
      "division": "বরিশাল"
    },
    {
      "id": "f5b997dfb80372",
      "label": "বরিশাল-১",
      "district": "বরিশাল",
      "division": "বরিশাল"
    },
    {
      "id": "b8a32155d1dafe",
      "label": "বরিশাল-২",
      "district": "বরিশাল",
      "division": "বরিশাল"
    },
    {
      "id": "3e888a3beab1dd",
      "label": "বরিশাল-৩",
      "district": "বরিশাল",
      "division": "বরিশাল"
    },
    {
      "id": "f5ffb5f3bc4d0b",
      "label": "বরিশাল-৪",
      "district": "বরিশাল",
      "division": "বরিশাল"
    },
    {
      "id": "8c83d9a30f6a9e",
      "label": "বরিশাল-৫",
      "district": "বরিশাল",
      "division": "বরিশাল"
    },
    {
      "id": "6c1321f2b68c88",
      "label": "বরিশাল-৬",
      "district": "বরিশাল",
      "division": "বরিশাল"
    },
    {
      "id": "ce3e0dc42a1722",
      "label": "বাগেরহাট-১",
      "district": "বাগেরহাট",
      "division": "খুলনা"
    },
    {
      "id": "50b8aca7f0e11f",
      "label": "বাগেরহাট-২",
      "district": "বাগেরহাট",
      "division": "খুলনা"
    },
    {
      "id": "2f3409bfa2c935",
      "label": "বাগেরহাট-৩",
      "district": "বাগেরহাট",
      "division": "খুলনা"
    },
    {
      "id": "32d7c8db560ddf",
      "label": "বাগেরহাট-৪",
      "district": "বাগেরহাট",
      "division": "খুলনা"
    },
    {
      "id": "5852a400cceb21",
      "label": "বান্দরবান",
      "district": "বান্দরবান",
      "division": "চট্টগ্রাম"
    },
    {
      "id": "564548fc117d4f",
      "label": "ব্রাহ্মণবাড়িয়া-১",
      "district": "ব্রাহ্মণবাড়িয়া",
      "division": "চট্টগ্রাম"
    },
    {
      "id": "018d3c08b968b0",
      "label": "ব্রাহ্মণবাড়িয়া-২",
      "district": "ব্রাহ্মণবাড়িয়া",
      "division": "চট্টগ্রাম"
    },
    {
      "id": "b2549e7ef553a8",
      "label": "ব্রাহ্মণবাড়িয়া-৩",
      "district": "ব্রাহ্মণবাড়িয়া",
      "division": "চট্টগ্রাম"
    },
    {
      "id": "703e6ac79f77e2",
      "label": "ব্রাহ্মণবাড়িয়া-৪",
      "district": "ব্রাহ্মণবাড়িয়া",
      "division": "চট্টগ্রাম"
    },
    {
      "id": "743d01cecf1bf0",
      "label": "ব্রাহ্মণবাড়িয়া-৫",
      "district": "ব্রাহ্মণবাড়িয়া",
      "division": "চট্টগ্রাম"
    },
    {
      "id": "e0e370fc053d75",
      "label": "ব্রাহ্মণবাড়িয়া-৬",
      "district": "ব্রাহ্মণবাড়িয়া",
      "division": "চট্টগ্রাম"
    },
    {
      "id": "db3fb0e45e5dd6",
      "label": "ভোলা-১",
      "district": "ভোলা",
      "division": "বরিশাল"
    },
    {
      "id": "6d58b543c46b52",
      "label": "ভোলা-২",
      "district": "ভোলা",
      "division": "বরিশাল"
    },
    {
      "id": "19f82f0f6d2300",
      "label": "ভোলা-৩",
      "district": "ভোলা",
      "division": "বরিশাল"
    },
    {
      "id": "52afbfa8cc7d8c",
      "label": "ভোলা-৪",
      "district": "ভোলা",
      "division": "বরিশাল"
    },
    {
      "id": "ddbb92f5cccd9a",
      "label": "ময়মনসিংহ-১",
      "district": "ময়মনসিংহ",
      "division": "ময়মনসিংহ"
    },
    {
      "id": "65c7163f73995a",
      "label": "ময়মনসিংহ-২",
      "district": "ময়মনসিংহ",
      "division": "ময়মনসিংহ"
    },
    {
      "id": "974e25dc435ff8",
      "label": "ময়মনসিংহ-৩",
      "district": "ময়মনসিংহ",
      "division": "ময়মনসিংহ"
    },
    {
      "id": "2840400c052c83",
      "label": "ময়মনসিংহ-৫",
      "district": "ময়মনসিংহ",
      "division": "ময়মনসিংহ"
    },
    {
      "id": "3e8bc7ecdb0b8e",
      "label": "ময়মনসিংহ-৬",
      "district": "ময়মনসিংহ",
      "division": "ময়মনসিংহ"
    },
    {
      "id": "7bb73bb579fe12",
      "label": "ময়মনসিংহ-৮",
      "district": "ময়মনসিংহ",
      "division": "ময়মনসিংহ"
    },
    {
      "id": "e7b362dbf5e095",
      "label": "ময়মনসিংহ-৯",
      "district": "ময়মনসিংহ",
      "division": "ময়মনসিংহ"
    },
    {
      "id": "3174eca9c8e2c5",
      "label": "ময়মনসিংহ-১০",
      "district": "ময়মনসিংহ",
      "division": "ময়মনসিংহ"
    },
    {
      "id": "a407d10f0d088d",
      "label": "ময়মনসিংহ-১১",
      "district": "ময়মনসিংহ",
      "division": "ময়মনসিংহ"
    },
    {
      "id": "cc60616faa6b44",
      "label": "মাগুরা-১",
      "district": "মাগুরা",
      "division": "খুলনা"
    },
    {
      "id": "e9357c9cc801b0",
      "label": "মাগুরা-২",
      "district": "মাগুরা",
      "division": "খুলনা"
    },
    {
      "id": "44db2fb4db57c7",
      "label": "মাদারীপুর-১",
      "district": "মাদারীপুর",
      "division": "ঢাকা"
    },
    {
      "id": "766bbbf2bfc2a2",
      "label": "মাদারীপুর-২",
      "district": "মাদারীপুর",
      "division": "ঢাকা"
    },
    {
      "id": "bcf79abf4fd981",
      "label": "মাদারীপুর-৩",
      "district": "মাদারীপুর",
      "division": "ঢাকা"
    },
    {
      "id": "276159fb03861e",
      "label": "মানিকগঞ্জ-১",
      "district": "মানিকগঞ্জ",
      "division": "ঢাকা"
    },
    {
      "id": "8069956d73e931",
      "label": "মানিকগঞ্জ-২",
      "district": "মানিকগঞ্জ",
      "division": "ঢাকা"
    },
    {
      "id": "436391684b08ac",
      "label": "মানিকগঞ্জ-৩",
      "district": "মানিকগঞ্জ",
      "division": "ঢাকা"
    },
    {
      "id": "c8a2ccd8eeb3cf",
      "label": "মুন্সীগঞ্জ-১",
      "district": "মুন্সীগঞ্জ",
      "division": "ঢাকা"
    },
    {
      "id": "5f8946e1831cc5",
      "label": "মুন্সীগঞ্জ-২",
      "district": "মুন্সীগঞ্জ",
      "division": "ঢাকা"
    },
    {
      "id": "4921ba4d36bd92",
      "label": "মুন্সীগঞ্জ-৩",
      "district": "মুন্সীগঞ্জ",
      "division": "ঢাকা"
    },
    {
      "id": "0acaede242cf20",
      "label": "মেহেরপুর-১",
      "district": "মেহেরপুর",
      "division": "খুলনা"
    },
    {
      "id": "67c692d9d5341a",
      "label": "মেহেরপুর-২",
      "district": "মেহেরপুর",
      "division": "খুলনা"
    },
    {
      "id": "da324d33e4d495",
      "label": "মৌলভীবাজার-১",
      "district": "মৌলভীবাজার",
      "division": "সিলেট"
    },
    {
      "id": "b4c089e531bba5",
      "label": "মৌলভীবাজার-২",
      "district": "মৌলভীবাজার",
      "division": "সিলেট"
    },
    {
      "id": "aea1e678ff168d",
      "label": "মৌলভীবাজার-৩",
      "district": "মৌলভীবাজার",
      "division": "সিলেট"
    },
    {
      "id": "132c9c38f71c4a",
      "label": "মৌলভীবাজার-৪",
      "district": "মৌলভীবাজার",
      "division": "সিলেট"
    },
    {
      "id": "1d4c5e857e14b3",
      "label": "যশোর-১",
      "district": "যশোর",
      "division": "খুলনা"
    },
    {
      "id": "9b659855ee35c4",
      "label": "যশোর-২",
      "district": "যশোর",
      "division": "খুলনা"
    },
    {
      "id": "08be6be1e37c84",
      "label": "যশোর-৩",
      "district": "যশোর",
      "division": "খুলনা"
    },
    {
      "id": "6b14a233f9d0d0",
      "label": "যশোর-৫",
      "district": "যশোর",
      "division": "খুলনা"
    },
    {
      "id": "98a035274c89dd",
      "label": "যশোর-৬",
      "district": "যশোর",
      "division": "খুলনা"
    },
    {
      "id": "347eb5bf4cae4a",
      "label": "রংপুর-১",
      "district": "রংপুর",
      "division": "রংপুর"
    },
    {
      "id": "dcd1aea4712b13",
      "label": "রংপুর-২",
      "district": "রংপুর",
      "division": "রংপুর"
    },
    {
      "id": "6302ce463065d4",
      "label": "রংপুর-৩",
      "district": "রংপুর",
      "division": "রংপুর"
    },
    {
      "id": "31bed0ab3a3d9f",
      "label": "রংপুর-৪",
      "district": "রংপুর",
      "division": "রংপুর"
    },
    {
      "id": "28666d9e590a8a",
      "label": "রংপুর-৫",
      "district": "রংপুর",
      "division": "রংপুর"
    },
    {
      "id": "97c9c325929ab2",
      "label": "রংপুর-৬",
      "district": "রংপুর",
      "division": "রংপুর"
    },
    {
      "id": "87e94cdb8ee6b7",
      "label": "রাঙ্গামাটি",
      "district": "রাঙ্গামাটি",
      "division": "চট্টগ্রাম"
    },
    {
      "id": "7736e8c412811b",
      "label": "রাজবাড়ী-১",
      "district": "রাজবাড়ী",
      "division": "ঢাকা"
    },
    {
      "id": "2ad029df8297fe",
      "label": "রাজবাড়ী-২",
      "district": "রাজবাড়ী",
      "division": "ঢাকা"
    },
    {
      "id": "0d099f9903cd3a",
      "label": "রাজশাহী-১",
      "district": "রাজশাহী",
      "division": "রাজশাহী"
    },
    {
      "id": "21c95218a33027",
      "label": "রাজশাহী-২",
      "district": "রাজশাহী",
      "division": "রাজশাহী"
    },
    {
      "id": "636902f3d5e54c",
      "label": "রাজশাহী-৩",
      "district": "রাজশাহী",
      "division": "রাজশাহী"
    },
    {
      "id": "7453e46ecce312",
      "label": "রাজশাহী-৪",
      "district": "রাজশাহী",
      "division": "রাজশাহী"
    },
    {
      "id": "204ec5f1750a69",
      "label": "রাজশাহী-৫",
      "district": "রাজশাহী",
      "division": "রাজশাহী"
    },
    {
      "id": "d33237ce4eedf0",
      "label": "রাজশাহী-৬",
      "district": "রাজশাহী",
      "division": "রাজশাহী"
    },
    {
      "id": "60538da7d9a48b",
      "label": "লক্ষ্মীপুর-১",
      "district": "লক্ষ্মীপুর",
      "division": "চট্টগ্রাম"
    },
    {
      "id": "db76675fabd7f2",
      "label": "লক্ষ্মীপুর-২",
      "district": "লক্ষ্মীপুর",
      "division": "চট্টগ্রাম"
    },
    {
      "id": "6c182940f44ec8",
      "label": "লক্ষ্মীপুর-৩",
      "district": "লক্ষ্মীপুর",
      "division": "চট্টগ্রাম"
    },
    {
      "id": "eff9a365f35d53",
      "label": "লক্ষ্মীপুর-৪",
      "district": "লক্ষ্মীপুর",
      "division": "চট্টগ্রাম"
    },
    {
      "id": "23607b71b61ed2",
      "label": "লালমনিরহাট-১",
      "district": "লালমনিরহাট",
      "division": "রংপুর"
    },
    {
      "id": "ae30993c32cf7c",
      "label": "লালমনিরহাট-২",
      "district": "লালমনিরহাট",
      "division": "রংপুর"
    },
    {
      "id": "023d0b6366b8ce",
      "label": "লালমনিরহাট-৩",
      "district": "লালমনিরহাট",
      "division": "রংপুর"
    },
    {
      "id": "b7a40b10b32db7",
      "label": "শরীয়তপুর-১",
      "district": "শরীয়তপুর",
      "division": "ঢাকা"
    },
    {
      "id": "060ba81eb86da4",
      "label": "শরীয়তপুর-২",
      "district": "শরীয়তপুর",
      "division": "ঢাকা"
    },
    {
      "id": "fcc73b81ab56fb",
      "label": "শরীয়তপুর-3",
      "district": "শরীয়তপুর",
      "division": "ঢাকা"
    },
    {
      "id": "d4c365fa9ac181",
      "label": "শেরপুর-১",
      "district": "শেরপুর",
      "division": "ময়মনসিংহ"
    },
    {
      "id": "07212c1c417979",
      "label": "শেরপুর-২",
      "district": "শেরপুর",
      "division": "ময়মনসিংহ"
    },
    {
      "id": "165b495e7da376",
      "label": "শেরপুর-৩",
      "district": "শেরপুর",
      "division": "ময়মনসিংহ"
    },
    {
      "id": "f2f79a7a4a6b0e",
      "label": "সাতক্ষীরা-১",
      "district": "সাতক্ষীরা",
      "division": "খুলনা"
    },
    {
      "id": "94c8bf9749c9b3",
      "label": "সাতক্ষীরা-২",
      "district": "সাতক্ষীরা",
      "division": "খুলনা"
    },
    {
      "id": "5facd9892c327c",
      "label": "সাতক্ষীরা-৩",
      "district": "সাতক্ষীরা",
      "division": "খুলনা"
    },
    {
      "id": "9e9573f9f4420d",
      "label": "সাতক্ষীরা-৪",
      "district": "সাতক্ষীরা",
      "division": "খুলনা"
    },
    {
      "id": "bda4245e7afc4c",
      "label": "সিরাজগঞ্জ-১",
      "district": "সিরাজগঞ্জ",
      "division": "রাজশাহী"
    },
    {
      "id": "7f8f78b249f651",
      "label": "সিরাজগঞ্জ-২",
      "district": "সিরাজগঞ্জ",
      "division": "রাজশাহী"
    },
    {
      "id": "e0d333f06c30d2",
      "label": "সিরাজগঞ্জ-৩",
      "district": "সিরাজগঞ্জ",
      "division": "রাজশাহী"
    },
    {
      "id": "adcfaf1a85526b",
      "label": "সিরাজগঞ্জ-৪",
      "district": "সিরাজগঞ্জ",
      "division": "রাজশাহী"
    },
    {
      "id": "8230e1b7cfcb21",
      "label": "সিরাজগঞ্জ-৫",
      "district": "সিরাজগঞ্জ",
      "division": "রাজশাহী"
    },
    {
      "id": "47e9a3af6aabd0",
      "label": "সিরাজগঞ্জ-৬",
      "district": "সিরাজগঞ্জ",
      "division": "রাজশাহী"
    },
    {
      "id": "fde09805f8cad8",
      "label": "সিলেট-১",
      "district": "সিলেট",
      "division": "সিলেট"
    },
    {
      "id": "454d2f97671b3f",
      "label": "সিলেট-২",
      "district": "সিলেট",
      "division": "সিলেট"
    },
    {
      "id": "7d0b7cd95ec7e3",
      "label": "সিলেট-৩",
      "district": "সিলেট",
      "division": "সিলেট"
    },
    {
      "id": "28014807303d7e",
      "label": "সিলেট-৪",
      "district": "সিলেট",
      "division": "সিলেট"
    },
    {
      "id": "c6047db29da145",
      "label": "সিলেট-৫",
      "district": "সিলেট",
      "division": "সিলেট"
    },
    {
      "id": "8832f40f36ee91",
      "label": "সিলেট-৬",
      "district": "সিলেট",
      "division": "সিলেট"
    },
    {
      "id": "6d390804fe8141",
      "label": "সুনামগঞ্জ-১",
      "district": "সুনামগঞ্জ",
      "division": "সিলেট"
    },
    {
      "id": "27cb2199e3a217",
      "label": "সুনামগঞ্জ-২",
      "district": "সুনামগঞ্জ",
      "division": "সিলেট"
    },
    {
      "id": "780ca652972a93",
      "label": "সুনামগঞ্জ-৩",
      "district": "সুনামগঞ্জ",
      "division": "সিলেট"
    },
    {
      "id": "8d071666ea4acf",
      "label": "সুনামগঞ্জ-৪",
      "district": "সুনামগঞ্জ",
      "division": "সিলেট"
    },
    {
      "id": "7a91cd0f7447d6",
      "label": "সুনামগঞ্জ-৫",
      "district": "সুনামগঞ্জ",
      "division": "সিলেট"
    },
    {
      "id": "da047ddf7c5446",
      "label": "হবিগঞ্জ-১",
      "district": "হবিগঞ্জ",
      "division": "সিলেট"
    },
    {
      "id": "81bb5bee2249f5",
      "label": "হবিগঞ্জ-২",
      "district": "হবিগঞ্জ",
      "division": "সিলেট"
    },
    {
      "id": "06dcfaedcb20ac",
      "label": "হবিগঞ্জ-৩",
      "district": "হবিগঞ্জ",
      "division": "সিলেট"
    },
    {
      "id": "06143246445527",
      "label": "হবিগঞ্জ-৪",
      "district": "হবিগঞ্জ",
      "division": "সিলেট"
    }
  ],
  "readyIds": [
    "b3e5b8955f908d",
    "e01f71866f28f5",
    "1ae0a45e18c9ca",
    "b7b4f432bb504d",
    "62f90bdfa7ac5a",
    "712cff8627b976",
    "043564cfc886ac",
    "92dea2187dedac",
    "34c5e4dce5794e",
    "abbe759313a7f1",
    "c0d17669c69874",
    "75706d235f21e3",
    "d5b927bef5ffa8",
    "818b90b4925aa3",
    "670552a31d09ba",
    "494802114d1378",
    "e98278fb0e7a32",
    "eff6344b684b18",
    "db04302539ab02",
    "29271cf498765e",
    "b8fad0fa394a8f",
    "2224384aa00f0a",
    "9f6e90414a1781",
    "ab96556e5c2574",
    "770f2cf132ad69",
    "23e7c310573525",
    "6b79bfa7e35b8f",
    "60b6db323b9a0a",
    "bd76e7112e3402",
    "90eee1d575ba93",
    "6bc75f0999314d",
    "987e6309cd247c",
    "4bd9b1185ecdcd",
    "3a650c85084db8",
    "f822c27d44e30f",
    "23f8c359e4b625",
    "a67d264b8e7132",
    "db5a4ee4a04902",
    "b76d46838eb4fb",
    "49124210d1737e",
    "8eaef37b801edf",
    "30ad0fbe74d67d",
    "e1742a3b5ecff0",
    "344523d6ed72dd",
    "26c5bcaca71315",
    "ad643a813dc54f",
    "bcfad2c60285d5",
    "ed093ac768c92d",
    "5f6150670249a0",
    "0cf66ad5c0d0f5",
    "0f943fbca51a47",
    "e58fa63a3512cd",
    "0fabc0fe19d6ca",
    "c3fafa9c9ed8f6",
    "c64fae040d70e8",
    "2bcc43c03c10ab",
    "3cd8deaa0cff1d",
    "9afff1b4c416c4",
    "23b25959a66dc4",
    "747282f3f1d9ab",
    "c4795a561a5ba6",
    "7f73e5afbf28c0",
    "218c8de7efc49b",
    "1e435c013656fa",
    "f73687d95f97c2",
    "89674143c86ff0",
    "beb45ad0e8d56b",
    "2a1359f8e55c2e",
    "d8444b4c5fbf09",
    "9d80f60ecbcbbf",
    "162567d128e3b4",
    "71a92f27e43808",
    "43af6ac080371c",
    "0a728030d61767",
    "99a2483f089d80",
    "dd557d1a2eaa62",
    "dd8b02216c380a",
    "51dbe3ceb5a710",
    "118f820d9714b3",
    "6e82d903469d66",
    "c1baa6490934f9",
    "22134057d98cdd",
    "b9d8a6c2bf1ae6",
    "99b1b924ac0dfb",
    "f5a0d60d8d952e",
    "5afb43dc1e3137",
    "941ffa1b51ad0a",
    "ec73eb7765e438",
    "088c807e75df8d",
    "234ed3cee3a2d2",
    "cad084b62d1a37",
    "ba611fce67c3d3",
    "06e80edd425abe",
    "2410de3df6a6c9",
    "e4460557b732e2",
    "61121e76266721",
    "970e807c367cda",
    "d0e62a47175002",
    "3209bacb417062",
    "bd7ac76f08fee7",
    "dc9e7135fe2271",
    "f8b467e9d4682c",
    "05ddd5d194c04a",
    "57e593af97cbbb",
    "820960fe576c87",
    "6d47ab5d60b7a5",
    "650e38b7051558",
    "b770d247f7c0d0",
    "66c682101a04b4",
    "bf55e1d996cd4c",
    "d079265ca9a5ff",
    "d0369463a00ff4",
    "0a02d0df19eabf",
    "a8b19983faa659",
    "4820eb785f1363",
    "ccf0a17ef919a5",
    "575d28c1cbd83c",
    "a9632cb3eedd4f",
    "be019d273d7bcf",
    "df5e44439e7592",
    "fd6d029211bf61",
    "eed90e09edf286",
    "9f4c93fb934704",
    "4d097ad3a2beb3",
    "b4e68d063feb82",
    "7e5625871bd2de",
    "13d6d741b97867",
    "5220c578f97f72",
    "eb1a47e1b9064f",
    "ca0f28af469603",
    "65096c5a5af466",
    "07d9fac7ec3fd5",
    "9f370634aee96d",
    "a6b0c19b1ce017",
    "fd7d412d53be7a",
    "81b528743d7b76",
    "b020dfe4351f81",
    "bbbe01850a4712",
    "37ccd5d97a2416",
    "2fa3acecec198b",
    "cc796c15341a19",
    "082f3ce5584bd5",
    "aa8792cb1c3a2a",
    "3a6cd65343977b",
    "513106ca7568c5",
    "b071289d1d23f2",
    "e06ad4588cf176",
    "4e59c801325818",
    "117c4af3fd41a5",
    "2a504d4db41e65",
    "316232372f8e7f",
    "faf761bf16c453",
    "af53f92b08e07b",
    "d2a4f728cd4233",
    "5fe34688572842",
    "efcfe8d9cc3949",
    "6323c3a2b21f73",
    "8fba9d043097e6",
    "ef47a9e9042619",
    "ff261945340c65",
    "0a43d28fd9f1f3",
    "ce7bdbad7e0751",
    "2835defd1bb378",
    "311c0100aad637",
    "6bcfb71af6da2d",
    "b33caac01cbc77",
    "9d99145aa2dc8a",
    "4ab4aed46da321",
    "ff3a7c962318cb",
    "cda87d87128267",
    "7560dfdaf464c5",
    "6da821a34f8e3d",
    "fa5887592bb58e",
    "5b91ed4668d81d",
    "29dce0b329843d",
    "ad59d7d99fac5c",
    "2972e9b64ceeb1",
    "9a435d9763c378",
    "7764e6881bc7be",
    "e6c19601ec6960",
    "a3ab5fbbc36fd1",
    "7924b29b9ff63e",
    "04b58588426e4e",
    "32e2e7d8ed3e3c",
    "f3ef98a9560f3c",
    "05244196592904",
    "13f7b6af73f112",
    "976c427ab13c4a",
    "077e79be96dc39",
    "9c15540182efef",
    "f5b997dfb80372",
    "b8a32155d1dafe",
    "3e888a3beab1dd",
    "f5ffb5f3bc4d0b",
    "8c83d9a30f6a9e",
    "6c1321f2b68c88",
    "ce3e0dc42a1722",
    "50b8aca7f0e11f",
    "2f3409bfa2c935",
    "32d7c8db560ddf",
    "5852a400cceb21",
    "564548fc117d4f",
    "018d3c08b968b0",
    "b2549e7ef553a8",
    "703e6ac79f77e2",
    "743d01cecf1bf0",
    "e0e370fc053d75",
    "db3fb0e45e5dd6",
    "6d58b543c46b52",
    "19f82f0f6d2300",
    "52afbfa8cc7d8c",
    "ddbb92f5cccd9a",
    "65c7163f73995a",
    "974e25dc435ff8",
    "2840400c052c83",
    "3e8bc7ecdb0b8e",
    "7bb73bb579fe12",
    "e7b362dbf5e095",
    "3174eca9c8e2c5",
    "a407d10f0d088d",
    "cc60616faa6b44",
    "e9357c9cc801b0",
    "44db2fb4db57c7",
    "766bbbf2bfc2a2",
    "bcf79abf4fd981",
    "276159fb03861e",
    "8069956d73e931",
    "436391684b08ac",
    "c8a2ccd8eeb3cf",
    "5f8946e1831cc5",
    "4921ba4d36bd92",
    "0acaede242cf20",
    "67c692d9d5341a",
    "da324d33e4d495",
    "b4c089e531bba5",
    "aea1e678ff168d",
    "132c9c38f71c4a",
    "1d4c5e857e14b3",
    "9b659855ee35c4",
    "08be6be1e37c84",
    "6b14a233f9d0d0",
    "98a035274c89dd",
    "347eb5bf4cae4a",
    "dcd1aea4712b13",
    "6302ce463065d4",
    "31bed0ab3a3d9f",
    "28666d9e590a8a",
    "97c9c325929ab2",
    "87e94cdb8ee6b7",
    "7736e8c412811b",
    "2ad029df8297fe",
    "0d099f9903cd3a",
    "21c95218a33027",
    "636902f3d5e54c",
    "7453e46ecce312",
    "204ec5f1750a69",
    "d33237ce4eedf0",
    "60538da7d9a48b",
    "db76675fabd7f2",
    "6c182940f44ec8",
    "eff9a365f35d53",
    "23607b71b61ed2",
    "ae30993c32cf7c",
    "023d0b6366b8ce",
    "b7a40b10b32db7",
    "060ba81eb86da4",
    "fcc73b81ab56fb",
    "d4c365fa9ac181",
    "07212c1c417979",
    "165b495e7da376",
    "f2f79a7a4a6b0e",
    "94c8bf9749c9b3",
    "5facd9892c327c",
    "9e9573f9f4420d",
    "bda4245e7afc4c",
    "7f8f78b249f651",
    "e0d333f06c30d2",
    "adcfaf1a85526b",
    "8230e1b7cfcb21",
    "47e9a3af6aabd0",
    "fde09805f8cad8",
    "454d2f97671b3f",
    "7d0b7cd95ec7e3",
    "28014807303d7e",
    "c6047db29da145",
    "8832f40f36ee91",
    "6d390804fe8141",
    "27cb2199e3a217",
    "780ca652972a93",
    "8d071666ea4acf",
    "7a91cd0f7447d6",
    "da047ddf7c5446",
    "81bb5bee2249f5",
    "06dcfaedcb20ac",
    "06143246445527"
  ]
};
