import json
import re
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
CATALOG_PATH = ROOT / "shared" / "catalog.json"
PHOTO_MANIFEST_PATH = ROOT / "shared" / "service-image-sources.json"
OUTPUT_DIR = ROOT / "src" / "assets" / "illustrations" / "services"

PALETTES = {
    "home-cleaning": ("#8b9b79", "#e7ede0", "#f0cfa8"),
    "plumbing": ("#548f99", "#deedef", "#f3c98e"),
    "electrical-services": ("#bf9547", "#f2ead5", "#e6b85f"),
    "appliance-repair": ("#6f8eab", "#e4ebf0", "#edc690"),
    "painting": ("#bc7b69", "#f2e5df", "#e9bc83"),
    "carpentry": ("#a57a55", "#eee6dc", "#d9b17d"),
    "pest-control": ("#82936d", "#e6ebdf", "#e8c67f"),
    "beauty-wellness": ("#bb8588", "#f3e7e6", "#e9c2a9"),
    "moving-services": ("#b58a68", "#f0e7dc", "#d8b27f"),
    "vehicle-services": ("#708b91", "#e4ebea", "#e9bd7a"),
    "gardening": ("#77916d", "#e6ede1", "#ebd18d"),
    "computer-tech-support": ("#7785a0", "#e8eaf0", "#e7bd80"),
    "personal-consultations": ("#a18a62", "#eee9de", "#e8c687"),
    "photography": ("#8a7c9b", "#ebe8ef", "#edc68d"),
    "healthcare-services": ("#6c9b90", "#e1eeea", "#eac9a7"),
    "events-and-celebrations": ("#b77f72", "#f1e4df", "#ebc27f"),
}

SERVICE_KINDS = {
    "Full Home Cleaning": "house",
    "Deep Cleaning": "oven",
    "Bathroom Cleaning": "toilet",
    "Kitchen Cleaning": "kitchen",
    "Sofa and Carpet Cleaning": "sofa",
    "Tap and Faucet Repair": "faucet",
    "Pipe Leakage Repair": "leak",
    "Bathroom Plumbing": "shower",
    "Drain Cleaning": "drain",
    "Water Motor Repair": "pump",
    "Fan Installation": "fan",
    "Light Installation": "bulb",
    "Wiring and Electrical Repair": "wiring",
    "Switchboard Repair": "switchboard",
    "Inverter Installation": "inverter",
    "AC Service and Repair": "aircon",
    "Washing Machine Repair": "washer",
    "Refrigerator Repair": "fridge",
    "TV Repair": "television",
    "Microwave Repair": "microwave",
    "Interior Painting": "interior",
    "Exterior Painting": "exterior",
    "Wall Texture Design": "texture",
    "Door and Window Painting": "doorpaint",
    "Furniture Repair": "chair",
    "Door Repair": "hinge",
    "Wardrobe Installation": "wardrobe",
    "Custom Furniture Work": "cabinet",
    "General Pest Control": "spray",
    "Termite Treatment": "termite",
    "Cockroach Control": "cockroach",
    "Mosquito Control": "mosquito",
    "Home Salon Service": "salon",
    "Haircut and Styling": "scissors",
    "Bridal Makeup": "makeup",
    "Facial and Skincare": "skincare",
    "Home Shifting": "boxes",
    "Furniture Moving": "dolly",
    "Packing Services": "packing",
    "Local Transportation": "van",
    "Two-Wheeler Service": "scooter",
    "Car General Service": "engine",
    "Car Washing": "carwash",
    "Battery Assistance": "battery",
    "Garden Maintenance": "shears",
    "Plant Care": "watering",
    "Lawn Cleaning": "mower",
    "Garden Setup": "planter",
    "Laptop Repair": "laptop",
    "Desktop Repair": "desktop",
    "Software Installation": "software",
    "Wi-Fi and Network Setup": "router",
    "School Subject Tuition": "books",
    "Mathematics Tuition": "math",
    "Computer Programming Tuition": "code",
    "Online Tutoring": "online",
    "Event Photography": "camera",
    "Birthday Photography": "birthdaycam",
    "Product Photography": "productcam",
    "Portrait Photography": "portraitcam",
    "General Physician Consultation": "doctor",
    "Nurse at Home": "nurse",
    "Physiotherapy at Home": "physio",
    "Elderly Care Assistance": "walker",
    "Post-Surgery Care": "recovery",
    "Blood Sample Collection at Home": "blood",
    "Medical Attendant Services": "attendant",
    "Basic Health Checkup Booking": "checkup",
    "Birthday Party Planning": "party",
    "Wedding Planning": "wedding",
    "Event Decoration": "decor",
    "Catering Services": "catering",
    "Photography and Videography": "filmmaking",
    "DJ and Music Services": "dj",
    "Corporate Event Management": "conference",
    "Balloon Decoration": "balloons",
    "Stage and Lighting Setup": "stage",
    "Venue Booking Assistance": "venue",
}


def esc(value):
    return (
        str(value)
        .replace("&", "&amp;")
        .replace("<", "&lt;")
        .replace(">", "&gt;")
        .replace('"', "&quot;")
    )


def slug(value):
    return re.sub(r"-+", "-", re.sub(r"[^a-z0-9]+", "-", value.lower())).strip("-")


def object_art(kind):
    drawings = {
        "house": '<path d="M22 69 80 20l58 49v64H22z" fill="#fff" stroke="url(#edge)" stroke-width="5"/><path d="M65 133V88h31v45" fill="url(#warm)" stroke="url(#edge)" stroke-width="4"/><path d="M34 76h22v20H34zm71 0h22v20h-22z" fill="url(#glass)" stroke="url(#edge)" stroke-width="3"/><path d="m18 70 62-53 62 53" fill="none" stroke="url(#accent)" stroke-width="8" stroke-linecap="round" stroke-linejoin="round"/>',
        "oven": '<rect x="28" y="24" width="104" height="116" rx="14" fill="url(#warm)" stroke="url(#edge)" stroke-width="5"/><rect x="39" y="45" width="82" height="63" rx="8" fill="#f7f4ed" stroke="url(#edge)" stroke-width="4"/><path d="M53 88c8-20 20-20 28 0s20 20 28 0" fill="none" stroke="url(#accent)" stroke-width="6" stroke-linecap="round"/><circle cx="50" cy="34" r="4" fill="url(#edge)"/><circle cx="80" cy="34" r="4" fill="url(#edge)"/><circle cx="110" cy="34" r="4" fill="url(#edge)"/>',
        "toilet": '<path d="M48 30h62v41H48z" rx="8" fill="#fff" stroke="url(#edge)" stroke-width="5"/><path d="M38 71h84c-3 31-20 48-43 48S41 102 38 71Z" fill="url(#glass)" stroke="url(#edge)" stroke-width="5"/><path d="M67 119v15h34v-15" fill="none" stroke="url(#edge)" stroke-width="6" stroke-linecap="round"/><path d="M59 83h41" stroke="#fff" stroke-width="5" stroke-linecap="round"/>',
        "kitchen": '<path d="M24 104h112v31H24z" fill="url(#warm)" stroke="url(#edge)" stroke-width="4"/><path d="M35 104V46h90v58" fill="#fff" stroke="url(#edge)" stroke-width="5"/><rect x="45" y="57" width="70" height="36" rx="7" fill="url(#glass)" stroke="url(#edge)" stroke-width="4"/><path d="M57 77h46M80 57v36" stroke="#fff" stroke-width="4"/><path d="M54 46V30h48v16" fill="none" stroke="url(#accent)" stroke-width="5"/>',
        "sofa": '<path d="M34 79a13 13 0 0 1 13-13h66a13 13 0 0 1 13 13v13h9v39H25V92h9z" fill="url(#warm)" stroke="url(#edge)" stroke-width="5"/><path d="M54 67v44m52-44v44M35 93h88" fill="none" stroke="#fff" stroke-width="5"/><path d="M43 130v9m76-9v9" stroke="url(#edge)" stroke-width="5" stroke-linecap="round"/>',
        "faucet": '<path d="M43 115V77a17 17 0 0 1 17-17h39a20 20 0 0 1 20 20v9h-18v-8a5 5 0 0 0-5-5H62v39" fill="none" stroke="url(#edge)" stroke-width="12" stroke-linecap="round" stroke-linejoin="round"/><path d="M34 115h45v17H34zM92 49V32m-10 9h20" fill="none" stroke="url(#accent)" stroke-width="6" stroke-linecap="round"/>',
        "leak": '<path d="M35 40h39v31h34v27h-34v36H47V85H35z" fill="url(#glass)" stroke="url(#edge)" stroke-width="5"/><path d="M107 110c0 11-8 16-15 16s-12-5-12-12c0-8 12-22 12-22s15 11 15 18Z" fill="url(#accent)" class="droplet"/><path d="M41 51h25M49 105v20" stroke="#fff" stroke-width="5" stroke-linecap="round"/>',
        "shower": '<path d="M39 78V52a41 41 0 0 1 82 0v15" fill="none" stroke="url(#edge)" stroke-width="8"/><path d="M113 61h26v12h-26z" fill="url(#warm)" stroke="url(#edge)" stroke-width="4"/><path d="M120 77v25m-13-25v25m26-25v25" stroke="url(#glass)" stroke-width="4" stroke-linecap="round"/><path d="M30 112h107v21H30z" fill="#fff" stroke="url(#edge)" stroke-width="4"/>',
        "drain": '<circle cx="80" cy="84" r="54" fill="url(#glass)" stroke="url(#edge)" stroke-width="5"/><circle cx="80" cy="84" r="30" fill="#f7f4ed" stroke="url(#edge)" stroke-width="4"/><path d="M55 84h50M80 59v50M62 66l36 36m0-36L62 102" stroke="url(#accent)" stroke-width="4" stroke-linecap="round"/><path d="M77 26c-9-13 8-16 0-28" fill="none" stroke="url(#glass)" stroke-width="4" class="steam"/>',
        "pump": '<rect x="37" y="55" width="82" height="71" rx="15" fill="url(#warm)" stroke="url(#edge)" stroke-width="5"/><circle cx="78" cy="90" r="23" fill="url(#glass)" stroke="url(#edge)" stroke-width="4"/><path d="M78 72v36m-18-18h36m-31-13 26 26m0-26-26 26" stroke="#fff" stroke-width="4"/><path d="M53 54V39h49v15m17 18h15v32h-15" fill="none" stroke="url(#edge)" stroke-width="5"/>',
        "fan": '<circle cx="80" cy="79" r="13" fill="url(#warm)" stroke="url(#edge)" stroke-width="4"/><path d="M78 65c-3-24-20-42-34-37-15 6 8 26 29 44m20 7c23-7 44-1 44 14s-29 12-53 0m-9 0c-8 23-25 36-37 27s13-29 41-42" fill="url(#glass)" stroke="url(#edge)" stroke-width="4" class="rotor"/><path d="M80 22v44m0 27v45" stroke="url(#edge)" stroke-width="6" stroke-linecap="round"/>',
        "bulb": '<path d="M80 24a43 43 0 0 0-25 78c8 5 10 12 10 20h30c0-8 2-15 10-20a43 43 0 0 0-25-78Z" fill="url(#warm)" stroke="url(#edge)" stroke-width="5"/><path d="M65 124h30m-27 10h24m-20 10h16M80 49v42m-16-22h32" stroke="url(#edge)" stroke-width="5" stroke-linecap="round"/><path d="m43 43-8-8m90 8 8-8" stroke="url(#accent)" stroke-width="5" class="spark"/>',
        "wiring": '<path d="M30 43c35 0 35 44 70 44s33-43 70-43" fill="none" stroke="url(#accent)" stroke-width="8" stroke-linecap="round"/><path d="M32 113c34 0 34-32 68-32s34 33 68 33" fill="none" stroke="url(#glass)" stroke-width="8" stroke-linecap="round"/><rect x="21" y="30" width="20" height="99" rx="8" fill="url(#warm)" stroke="url(#edge)" stroke-width="4"/><path d="M127 96h33v31h-33zM135 105l17 13m0-13-17 13" stroke="url(#edge)" stroke-width="4"/>',
        "switchboard": '<rect x="36" y="27" width="88" height="110" rx="13" fill="#fff" stroke="url(#edge)" stroke-width="5"/><rect x="51" y="43" width="22" height="39" rx="8" fill="url(#glass)" stroke="url(#edge)" stroke-width="4"/><rect x="87" y="43" width="22" height="39" rx="8" fill="url(#warm)" stroke="url(#edge)" stroke-width="4"/><circle cx="62" cy="107" r="8" fill="url(#accent)"/><circle cx="98" cy="107" r="8" fill="url(#accent)"/>',
        "inverter": '<rect x="36" y="29" width="88" height="109" rx="13" fill="url(#glass)" stroke="url(#edge)" stroke-width="5"/><rect x="51" y="45" width="58" height="30" rx="5" fill="#f7f4ed" stroke="url(#edge)" stroke-width="3"/><path d="M63 61h10m5 0h10m6 0h3m-33 34h40v25H64z" fill="none" stroke="url(#edge)" stroke-width="4"/><path d="m80 99-7 11h8l-3 8 10-13h-8l3-6" fill="url(#accent)"/>',
        "aircon": '<rect x="24" y="41" width="112" height="69" rx="14" fill="#fff" stroke="url(#edge)" stroke-width="5"/><path d="M40 77h80m-72 13h64m-59 8h54" stroke="url(#glass)" stroke-width="5" stroke-linecap="round"/><circle cx="117" cy="58" r="5" fill="url(#accent)"/><path d="M51 116c0 9-10 9-10 18m46-18c0 9-10 9-10 18m45-18c0 9-10 9-10 18" fill="none" stroke="url(#glass)" stroke-width="4" class="steam"/>',
        "washer": '<rect x="37" y="23" width="86" height="119" rx="14" fill="url(#glass)" stroke="url(#edge)" stroke-width="5"/><rect x="49" y="35" width="62" height="18" rx="5" fill="#fff"/><circle cx="80" cy="96" r="31" fill="#fff" stroke="url(#edge)" stroke-width="4"/><circle cx="80" cy="96" r="21" fill="url(#glass)" stroke="url(#accent)" stroke-width="4"/><path d="M65 97c8-12 22-12 30 0" fill="none" stroke="#fff" stroke-width="4" class="wave"/>',
        "fridge": '<rect x="43" y="20" width="75" height="123" rx="12" fill="#fff" stroke="url(#edge)" stroke-width="5"/><path d="M44 76h73" stroke="url(#edge)" stroke-width="4"/><path d="M105 42v20m0 29v23" stroke="url(#accent)" stroke-width="5" stroke-linecap="round"/><rect x="52" y="31" width="55" height="37" rx="6" fill="url(#glass)" opacity=".8"/><path d="M54 85h53v48H54z" fill="url(#warm)" opacity=".65"/>',
        "television": '<rect x="23" y="31" width="114" height="82" rx="12" fill="url(#edge)" stroke="url(#edge)" stroke-width="5"/><rect x="32" y="40" width="96" height="63" rx="7" fill="url(#glass)"/><path d="m70 113-7 19m32-19 7 19m-46 0h52" stroke="url(#edge)" stroke-width="5" stroke-linecap="round"/><circle cx="118" cy="123" r="4" fill="url(#accent)"/>',
        "microwave": '<rect x="24" y="39" width="112" height="78" rx="12" fill="url(#warm)" stroke="url(#edge)" stroke-width="5"/><rect x="36" y="51" width="68" height="53" rx="6" fill="url(#glass)" stroke="url(#edge)" stroke-width="3"/><circle cx="120" cy="62" r="5" fill="url(#edge)"/><circle cx="120" cy="82" r="5" fill="url(#accent)"/><circle cx="69" cy="77" r="18" fill="none" stroke="#fff" stroke-width="3"/><path d="M58 77h22" stroke="#fff" stroke-width="3" class="wave"/>',
        "interior": '<path d="M27 29h105v105H27z" fill="#fff" stroke="url(#edge)" stroke-width="5"/><path d="M40 44h79v77H40z" fill="url(#warm)" opacity=".7"/><path d="M48 112V82l21-18 20 18v30" fill="none" stroke="url(#glass)" stroke-width="6"/><path d="M116 46v54" stroke="url(#accent)" stroke-width="8" stroke-linecap="round" class="roller"/>',
        "exterior": '<path d="M22 71 80 22l58 49v66H22z" fill="url(#warm)" stroke="url(#edge)" stroke-width="5"/><path d="M44 81h25v25H44zm47 0h25v25H91z" fill="url(#glass)" stroke="url(#edge)" stroke-width="3"/><path d="M65 137V98h29v39" fill="#fff" stroke="url(#edge)" stroke-width="4"/><path d="m30 60 13 11M117 47l15 10M22 82l15 3" stroke="url(#accent)" stroke-width="5"/>',
        "texture": '<rect x="28" y="25" width="104" height="112" rx="9" fill="url(#warm)" stroke="url(#edge)" stroke-width="5"/><path d="m39 46 27-9 12 18-21 13-18-4zm57-2 25 7-7 20-30-2zM42 92l16-11 20 8-3 28-30 4zm55-3 23 7-4 28-27-5z" fill="url(#glass)" stroke="#fff" stroke-width="3"/><path d="m104 43 24-17 12 12-24 18" fill="url(#accent)" stroke="url(#edge)" stroke-width="3"/>',
        "doorpaint": '<rect x="36" y="22" width="83" height="120" rx="7" fill="url(#warm)" stroke="url(#edge)" stroke-width="5"/><rect x="48" y="34" width="59" height="42" rx="4" fill="url(#glass)" stroke="#fff" stroke-width="3"/><path d="M48 88h59v41H48z" fill="none" stroke="#fff" stroke-width="4"/><circle cx="101" cy="83" r="4" fill="url(#accent)"/><path d="m124 40 14-13 12 11-14 14m-12-12 12 11v54" fill="none" stroke="url(#edge)" stroke-width="5" stroke-linecap="round" class="roller"/>',
        "chair": '<path d="M48 32h66v54H48z" fill="url(#warm)" stroke="url(#edge)" stroke-width="5"/><path d="M42 85h80v20H42z" fill="url(#glass)" stroke="url(#edge)" stroke-width="5"/><path d="M50 105v31m64-31v31m-60-78h54" stroke="url(#edge)" stroke-width="6" stroke-linecap="round"/><path d="m55 54 18 10m16-10 18 10" stroke="#fff" stroke-width="4"/>',
        "hinge": '<rect x="40" y="23" width="75" height="120" rx="7" fill="url(#warm)" stroke="url(#edge)" stroke-width="5"/><path d="M106 47h13v23h-13m0 31h13v23h-13" fill="url(#accent)" stroke="url(#edge)" stroke-width="3"/><circle cx="64" cy="82" r="4" fill="url(#edge)"/><path d="M119 51h20m-20 55h20" stroke="url(#edge)" stroke-width="4"/>',
        "wardrobe": '<rect x="25" y="20" width="110" height="124" rx="12" fill="url(#warm)" stroke="url(#edge)" stroke-width="5"/><path d="M80 21v122M41 37h28v91H41zm50 0h28v91H91z" fill="url(#glass)" stroke="url(#edge)" stroke-width="3"/><circle cx="63" cy="83" r="3" fill="url(#accent)"/><circle cx="97" cy="83" r="3" fill="url(#accent)"/>',
        "cabinet": '<path d="m25 54 55-32 55 32v83l-55 23-55-23z" fill="url(#warm)" stroke="url(#edge)" stroke-width="5"/><path d="m25 54 55 24 55-24M80 78v82M39 60v60l28 12V73m40-13v60l-18 8V73" fill="none" stroke="#fff" stroke-width="4"/><circle cx="58" cy="96" r="3" fill="url(#accent)"/><circle cx="101" cy="96" r="3" fill="url(#accent)"/>',
        "spray": '<path d="M55 48h48l12 83H43z" fill="url(#glass)" stroke="url(#edge)" stroke-width="5"/><path d="M64 47V31h30v17m0-12h25v12H99" fill="none" stroke="url(#edge)" stroke-width="6" stroke-linejoin="round"/><path d="M115 35h24" stroke="url(#accent)" stroke-width="4" stroke-linecap="round" class="mist"/><circle cx="40" cy="37" r="5" fill="url(#accent)"/><circle cx="27" cy="51" r="3" fill="url(#accent)"/>',
        "termite": '<path d="M27 105 53 73l20 18 27-41 35 55v31H27z" fill="url(#warm)" stroke="url(#edge)" stroke-width="5"/><path d="m44 115 18-25m13 20 19-30m14 33 17-24" stroke="url(#edge)" stroke-width="5"/><ellipse cx="92" cy="44" rx="10" ry="15" fill="url(#accent)"/><circle cx="92" cy="24" r="7" fill="url(#accent)"/><path d="m84 40-12-8m28 8 12-8" stroke="url(#edge)" stroke-width="3"/>',
        "cockroach": '<ellipse cx="81" cy="92" rx="31" ry="43" fill="url(#warm)" stroke="url(#edge)" stroke-width="5"/><path d="M80 52v79m-24-53 48 28m-48 0 48-28M57 75 37 61m68 14 19-14M60 106 40 122m61-16 19 16" stroke="url(#edge)" stroke-width="4" stroke-linecap="round"/><circle cx="72" cy="42" r="7" fill="url(#edge)"/><circle cx="90" cy="42" r="7" fill="url(#edge)"/>',
        "mosquito": '<path d="m79 76-5-38m13 39 22-30m-29 28-33-14m35 18 35 6m-42 2-34 25m39-20 24 30" stroke="url(#edge)" stroke-width="4" stroke-linecap="round"/><ellipse cx="80" cy="86" rx="10" ry="26" fill="url(#accent)"/><path d="M70 69c-29-30-44-11-18 10m38-10c28-30 43-11 18 10" fill="none" stroke="url(#glass)" stroke-width="5"/><circle cx="81" cy="57" r="9" fill="url(#edge)"/>',
        "salon": '<path d="M46 111c0-34 16-57 43-57s43 23 43 57H46z" fill="url(#warm)" stroke="url(#edge)" stroke-width="5"/><path d="M55 111h68v24H55zM68 135v8m42-8v8" fill="url(#glass)" stroke="url(#edge)" stroke-width="4"/><path d="M79 51c-6-27 30-30 37-3" fill="none" stroke="url(#accent)" stroke-width="8" class="sway"/><circle cx="91" cy="76" r="11" fill="#f4cfb4"/>',
        "scissors": '<circle cx="46" cy="113" r="17" fill="none" stroke="url(#accent)" stroke-width="7"/><circle cx="74" cy="126" r="15" fill="none" stroke="url(#accent)" stroke-width="7"/><path d="m58 106 63-70m-35 88 39-66" stroke="url(#edge)" stroke-width="8" stroke-linecap="round"/><path d="M103 49c4-17 22-24 33-10s3 33-12 41" fill="none" stroke="url(#glass)" stroke-width="7"/>',
        "makeup": '<circle cx="73" cy="77" r="42" fill="url(#glass)" stroke="url(#edge)" stroke-width="5"/><circle cx="73" cy="77" r="27" fill="#fff"/><path d="M60 72c8-10 19-10 27 0m-23 13c6 7 13 7 19 0" fill="none" stroke="url(#accent)" stroke-width="4" stroke-linecap="round"/><rect x="113" y="48" width="20" height="63" rx="8" fill="url(#warm)" stroke="url(#edge)" stroke-width="4"/><circle cx="123" cy="42" r="11" fill="url(#accent)"/>',
        "skincare": '<path d="M80 29c-19 0-31 16-31 38 0 29 12 52 31 52s31-23 31-52c0-22-12-38-31-38Z" fill="url(#warm)" stroke="url(#edge)" stroke-width="5"/><path d="M59 74h42m-35 21c8 8 20 8 28 0" stroke="url(#accent)" stroke-width="5" stroke-linecap="round"/><path d="M122 44h19v85h-19zM125 35h13v9h-13z" fill="url(#glass)" stroke="url(#edge)" stroke-width="4"/><circle cx="65" cy="76" r="3" fill="url(#edge)"/><circle cx="95" cy="76" r="3" fill="url(#edge)"/>',
        "boxes": '<path d="m21 67 42-23 42 23v55l-42 22-42-22z" fill="url(#warm)" stroke="url(#edge)" stroke-width="5"/><path d="m63 44 43 23-43 23-42-23m42 23v54" fill="none" stroke="#fff" stroke-width="4"/><path d="m100 95 27-15 27 15v39l-27 14-27-14z" fill="url(#glass)" stroke="url(#edge)" stroke-width="4"/><path d="m127 80 27 15-27 15-27-15m27 15v38" fill="none" stroke="#fff" stroke-width="3"/>',
        "dolly": '<path d="M50 28v105h79m-79-27 65 27m-62-4 17 17m60-13 8 9" fill="none" stroke="url(#edge)" stroke-width="7" stroke-linecap="round"/><rect x="63" y="46" width="61" height="45" rx="7" fill="url(#warm)" stroke="url(#edge)" stroke-width="4"/><circle cx="54" cy="145" r="10" fill="url(#accent)"/><circle cx="128" cy="145" r="10" fill="url(#accent)"/>',
        "packing": '<path d="m34 54 45-25 45 25v70l-45 21-45-21z" fill="url(#warm)" stroke="url(#edge)" stroke-width="5"/><path d="m34 54 45 23 45-23M79 77v68" fill="none" stroke="#fff" stroke-width="4"/><path d="m26 39 111 78m-111 0 111-78" stroke="url(#glass)" stroke-width="5" class="wrap"/><path d="M68 28h23" stroke="url(#accent)" stroke-width="8"/>',
        "van": '<path d="M25 67h79v53H25z" fill="url(#warm)" stroke="url(#edge)" stroke-width="5"/><path d="M104 83h30l20 20v17h-50z" fill="url(#glass)" stroke="url(#edge)" stroke-width="5"/><circle cx="52" cy="124" r="13" fill="#f7f4ed" stroke="url(#edge)" stroke-width="5"/><circle cx="126" cy="124" r="13" fill="#f7f4ed" stroke="url(#edge)" stroke-width="5"/><path d="M112 89h18l14 14h-32z" fill="#fff"/>',
        "scooter": '<circle cx="43" cy="119" r="20" fill="#f7f4ed" stroke="url(#edge)" stroke-width="6"/><circle cx="122" cy="119" r="20" fill="#f7f4ed" stroke="url(#edge)" stroke-width="6"/><path d="M43 119h29l13-42h26l11 42H89l-16-34m29-8h19l9 12" fill="none" stroke="url(#accent)" stroke-width="8" stroke-linecap="round" stroke-linejoin="round"/><path d="M77 74h23m-35 8-12-17" stroke="url(#edge)" stroke-width="6" stroke-linecap="round"/>',
        "engine": '<path d="M39 63h83v67H39z" fill="url(#warm)" stroke="url(#edge)" stroke-width="5"/><path d="M55 63V46h22v17m22 0V46h20v17M39 83H25v27h14m83-27h17v27h-17" fill="none" stroke="url(#edge)" stroke-width="6"/><circle cx="80" cy="97" r="21" fill="url(#glass)" stroke="url(#edge)" stroke-width="4"/><path d="M68 98h24m-12-12v24" stroke="#fff" stroke-width="4"/>',
        "carwash": '<path d="M34 89 47 58h66l15 31" fill="url(#glass)" stroke="url(#edge)" stroke-width="5"/><path d="M27 89h120v31H27z" fill="url(#warm)" stroke="url(#edge)" stroke-width="5"/><circle cx="52" cy="120" r="11" fill="#fff" stroke="url(#edge)" stroke-width="4"/><circle cx="121" cy="120" r="11" fill="#fff" stroke="url(#edge)" stroke-width="4"/><path d="m32 47-8-9m32 4-2-12m80 25 9-8m-19-9 4-10" stroke="url(#glass)" stroke-width="5" stroke-linecap="round" class="droplet"/>',
        "battery": '<rect x="32" y="49" width="103" height="77" rx="10" fill="url(#warm)" stroke="url(#edge)" stroke-width="5"/><path d="M57 49V37h17v12m33 0V37h17v12M80 65v44m-21-22h42" stroke="url(#edge)" stroke-width="7" stroke-linecap="round"/><path d="m111 73-16 23h14l-8 19 22-29h-15l8-13" fill="url(#accent)"/>',
        "shears": '<path d="M47 125 115 39m-47 99 53-88" stroke="url(#edge)" stroke-width="8" stroke-linecap="round"/><circle cx="40" cy="133" r="15" fill="none" stroke="url(#accent)" stroke-width="7"/><circle cx="72" cy="147" r="14" fill="none" stroke="url(#accent)" stroke-width="7"/><path d="M109 45c14-22 35-20 38-5s-19 24-37 21" fill="none" stroke="url(#glass)" stroke-width="6"/>',
        "watering": '<path d="M40 66h64l-7 67H47z" fill="url(#glass)" stroke="url(#edge)" stroke-width="5"/><path d="M49 66V47h40v19m14 12 34-9 14 11-40 23" fill="none" stroke="url(#edge)" stroke-width="6" stroke-linejoin="round"/><path d="M84 67c-17-23 0-40 18-44 3 19-2 33-18 44Z" fill="url(#accent)" stroke="url(#edge)" stroke-width="3"/><path d="M124 99c0 8-6 10-10 10s-8-3-8-8c0-6 8-15 8-15s10 7 10 13Z" fill="url(#glass)" class="droplet"/>',
        "mower": '<path d="M33 95h89l17 28H28z" fill="url(#warm)" stroke="url(#edge)" stroke-width="5"/><circle cx="52" cy="128" r="13" fill="#f7f4ed" stroke="url(#edge)" stroke-width="4"/><circle cx="120" cy="128" r="13" fill="#f7f4ed" stroke="url(#edge)" stroke-width="4"/><path d="M49 94 61 59h35l14 35m10-4 13-37h20" fill="none" stroke="url(#edge)" stroke-width="6" stroke-linecap="round"/><path d="M40 91c9-16 18-16 27 0m35 0c9-16 18-16 27 0" fill="none" stroke="url(#accent)" stroke-width="5"/>',
        "planter": '<path d="m40 80 80 0-9 56H49z" fill="url(#warm)" stroke="url(#edge)" stroke-width="5"/><path d="M80 79V42m0 25C47 68 43 43 57 33c17 2 23 17 23 34Zm0-7c5-26 29-34 41-20 0 17-16 26-41 28Z" fill="url(#accent)" stroke="url(#edge)" stroke-width="3"/><path d="M30 144h100" stroke="url(#edge)" stroke-width="5" stroke-linecap="round"/>',
        "laptop": '<path d="M44 35h74v65H44z" fill="url(#glass)" stroke="url(#edge)" stroke-width="5"/><path d="m32 103 98 0 12 22H21z" fill="url(#warm)" stroke="url(#edge)" stroke-width="5"/><path d="m68 52-13 13 13 13m24-26 13 13-13 13m-4-21-9 17" fill="none" stroke="url(#accent)" stroke-width="5" stroke-linecap="round" stroke-linejoin="round"/><circle cx="81" cy="112" r="3" fill="url(#edge)"/>',
        "desktop": '<rect x="29" y="29" width="99" height="78" rx="8" fill="url(#glass)" stroke="url(#edge)" stroke-width="5"/><path d="M80 107v25m-30 0h60" stroke="url(#edge)" stroke-width="6" stroke-linecap="round"/><rect x="46" y="45" width="64" height="44" rx="4" fill="#fff"/><path d="M55 55h44m-44 12h26m-26 12h36" stroke="url(#accent)" stroke-width="4" stroke-linecap="round"/><path d="M121 119h22v15h-22z" fill="url(#warm)" stroke="url(#edge)" stroke-width="3"/>',
        "software": '<rect x="27" y="30" width="106" height="83" rx="11" fill="url(#edge)"/><rect x="35" y="38" width="90" height="66" rx="6" fill="#f8f6f1"/><path d="m57 59-12 12 12 12m46-24 12 12-12 12m-13-29-12 34" fill="none" stroke="url(#accent)" stroke-width="5" stroke-linecap="round"/><path d="M80 113v20m-25 0h50" stroke="url(#edge)" stroke-width="6" stroke-linecap="round"/>',
        "router": '<rect x="37" y="87" width="87" height="42" rx="12" fill="url(#warm)" stroke="url(#edge)" stroke-width="5"/><path d="M50 87V43m60 44V43" stroke="url(#edge)" stroke-width="5" stroke-linecap="round"/><path d="M57 66a32 32 0 0 1 53 0M66 74a19 19 0 0 1 35 0m-25 10a6 6 0 0 1 14 0" fill="none" stroke="url(#glass)" stroke-width="5" stroke-linecap="round"/><circle cx="58" cy="109" r="4" fill="url(#accent)"/><circle cx="73" cy="109" r="4" fill="url(#accent)"/>',
        "books": '<path d="M29 43h53v94H29z" fill="url(#warm)" stroke="url(#edge)" stroke-width="4"/><path d="M84 33h55v104H84z" fill="url(#glass)" stroke="url(#edge)" stroke-width="4"/><path d="M43 56h26m-26 10h26m-26 10h26m27-27h28m-28 10h28m-28 10h28m-28 10h28" stroke="#fff" stroke-width="4" stroke-linecap="round"/><path d="M55 45v87m57-98v96" stroke="url(#edge)" stroke-width="3"/>',
        "math": '<rect x="26" y="27" width="108" height="111" rx="9" fill="url(#edge)"/><rect x="34" y="35" width="92" height="95" rx="5" fill="#f8f6f1"/><path d="M49 57h18m-9-9v18m32-11h20m-10-10v20M50 92h18m32 0h18m-60 20h20" stroke="url(#accent)" stroke-width="5" stroke-linecap="round"/><circle cx="91" cy="58" r="10" fill="none" stroke="url(#glass)" stroke-width="4"/>',
        "code": '<rect x="25" y="30" width="110" height="84" rx="10" fill="url(#edge)"/><rect x="33" y="38" width="94" height="68" rx="5" fill="#f8f6f1"/><path d="m53 59-10 11 10 11m53-22 10 11-10 11m-16-27-12 32m-21 3h47" fill="none" stroke="url(#accent)" stroke-width="5" stroke-linecap="round"/><path d="M80 114v18m-30 0h60" stroke="url(#edge)" stroke-width="6" stroke-linecap="round"/>',
        "online": '<rect x="26" y="31" width="107" height="82" rx="11" fill="url(#edge)"/><rect x="34" y="39" width="91" height="66" rx="6" fill="url(#glass)"/><circle cx="78" cy="66" r="16" fill="#f4cfb4"/><path d="M50 98c3-17 13-24 28-24s25 7 28 24" fill="url(#warm)"/><path d="M79 114v18m-28 0h56" stroke="url(#edge)" stroke-width="6" stroke-linecap="round"/><circle cx="118" cy="45" r="4" fill="url(#accent)"/>',
        "camera": '<rect x="27" y="49" width="106" height="75" rx="13" fill="url(#edge)" stroke="url(#edge)" stroke-width="4"/><path d="M51 49 62 35h39l11 14" fill="url(#warm)" stroke="url(#edge)" stroke-width="4"/><circle cx="80" cy="87" r="28" fill="url(#glass)" stroke="#fff" stroke-width="5"/><circle cx="80" cy="87" r="14" fill="url(#edge)"/><circle cx="117" cy="61" r="5" fill="url(#accent)"/>',
        "birthdaycam": '<rect x="28" y="66" width="103" height="67" rx="13" fill="url(#edge)"/><circle cx="79" cy="100" r="24" fill="url(#glass)" stroke="#fff" stroke-width="5"/><circle cx="79" cy="100" r="12" fill="url(#edge)"/><path d="M45 66 56 52h34l12 14" fill="url(#warm)" stroke="url(#edge)" stroke-width="4"/><path d="M43 43V26m-9 9 18 0m47-12v22m-9-11h18" stroke="url(#accent)" stroke-width="4" class="sway"/><circle cx="112" cy="33" r="11" fill="url(#warm)"/>',
        "productcam": '<path d="M28 117h106" stroke="url(#edge)" stroke-width="5" stroke-linecap="round"/><rect x="50" y="74" width="58" height="43" rx="7" fill="url(#warm)" stroke="url(#edge)" stroke-width="4"/><path d="M60 74V63h38v11" fill="none" stroke="url(#edge)" stroke-width="4"/><circle cx="80" cy="91" r="13" fill="url(#glass)" stroke="#fff" stroke-width="4"/><rect x="26" y="38" width="26" height="34" rx="6" fill="url(#glass)" stroke="url(#edge)" stroke-width="4"/><path d="M39 72v15m-9-7h18" stroke="url(#accent)" stroke-width="4"/>',
        "portraitcam": '<circle cx="85" cy="79" r="41" fill="url(#warm)" stroke="url(#edge)" stroke-width="4"/><circle cx="84" cy="68" r="14" fill="#f4cfb4"/><path d="M59 108c4-17 14-25 26-25s22 8 26 25" fill="url(#glass)"/><rect x="23" y="63" width="36" height="45" rx="8" fill="url(#edge)"/><circle cx="41" cy="85" r="11" fill="url(#glass)" stroke="#fff" stroke-width="4"/><path d="M31 63 36 53h18v10" fill="url(#warm)" stroke="url(#edge)" stroke-width="3"/>',
        "doctor": '<path d="M51 37c0 28 9 40 29 40s29-12 29-40" fill="none" stroke="url(#edge)" stroke-width="8"/><path d="M53 78v14c0 22 15 34 31 34s30-12 30-34V78" fill="none" stroke="url(#glass)" stroke-width="7"/><circle cx="80" cy="130" r="9" fill="url(#accent)"/><path d="M79 130v-24m0 0c0-13 17-13 17 0v4" fill="none" stroke="url(#edge)" stroke-width="5"/><circle cx="96" cy="112" r="5" fill="url(#warm)"/>',
        "nurse": '<circle cx="71" cy="54" r="20" fill="#f4cfb4" stroke="url(#edge)" stroke-width="3"/><path d="M49 79h47l16 57H39z" fill="url(#glass)" stroke="url(#edge)" stroke-width="5"/><path d="M72 91v30m-15-15h30" stroke="#fff" stroke-width="6" stroke-linecap="round"/><path d="M99 100c26-3 35 10 33 25-2 11-13 16-27 12" fill="none" stroke="url(#warm)" stroke-width="9" stroke-linecap="round"/><circle cx="121" cy="122" r="5" fill="url(#accent)"/>',
        "physio": '<path d="M42 105h79m-63 0 5-33c2-13 19-18 29-7l10 15m-22 25-18 26m46-26 20 24" fill="none" stroke="url(#edge)" stroke-width="9" stroke-linecap="round"/><circle cx="76" cy="48" r="17" fill="#f4cfb4" stroke="url(#edge)" stroke-width="3"/><path d="M68 105h39" stroke="url(#accent)" stroke-width="10" stroke-linecap="round"/><path d="M112 60c16 9 20 20 16 32" fill="none" stroke="url(#glass)" stroke-width="5" class="sway"/>',
        "walker": '<path d="M42 52v78m78-78v78M42 67h78m-78 48h78m-67-63 11-16m45 16-11-16" fill="none" stroke="url(#edge)" stroke-width="6" stroke-linecap="round"/><circle cx="79" cy="48" r="14" fill="#f4cfb4" stroke="url(#edge)" stroke-width="3"/><path d="M65 69h28l12 41H58z" fill="url(#warm)" stroke="url(#edge)" stroke-width="4"/><path d="m68 108-10 23m35-23 12 23" stroke="url(#edge)" stroke-width="6" stroke-linecap="round"/>',
        "recovery": '<rect x="39" y="39" width="84" height="92" rx="16" fill="url(#glass)" stroke="url(#edge)" stroke-width="5"/><path d="M80 59v48m-24-24h48" stroke="#fff" stroke-width="12" stroke-linecap="round"/><path d="M54 31c18-14 37-15 54 0m-54 108c18 14 37 15 54 0" fill="none" stroke="url(#accent)" stroke-width="5"/><path d="M22 88h18m84 0h18" stroke="url(#edge)" stroke-width="4"/>',
        "blood": '<rect x="53" y="36" width="54" height="96" rx="14" fill="#fff" stroke="url(#edge)" stroke-width="5"/><path d="M58 91h44v26c0 9-8 15-22 15s-22-6-22-15z" fill="#d98783"/><path d="M66 25h28v15H66z" fill="url(#warm)" stroke="url(#edge)" stroke-width="4"/><path d="M65 65h30" stroke="url(#glass)" stroke-width="5"/><circle cx="126" cy="57" r="13" fill="url(#accent)"/><path d="M126 49v16m-8-8h16" stroke="#fff" stroke-width="4"/>',
        "attendant": '<circle cx="62" cy="49" r="16" fill="#f4cfb4" stroke="url(#edge)" stroke-width="3"/><path d="M39 76h46l14 58H29z" fill="url(#warm)" stroke="url(#edge)" stroke-width="4"/><path d="M85 92h44v39H85z" fill="url(#glass)" stroke="url(#edge)" stroke-width="4"/><path d="M94 106h26m-13-13v26" stroke="#fff" stroke-width="4"/><path d="M50 134v9m39-9v9" stroke="url(#edge)" stroke-width="5"/>',
        "checkup": '<rect x="34" y="28" width="92" height="112" rx="12" fill="#fff" stroke="url(#edge)" stroke-width="5"/><path d="M55 28v-8h50v8" fill="none" stroke="url(#edge)" stroke-width="5"/><path d="M52 59h54m-54 19h54m-54 19h32" stroke="url(#glass)" stroke-width="5" stroke-linecap="round"/><circle cx="108" cy="114" r="11" fill="url(#accent)"/><path d="M102 114h12m-6-6v12" stroke="#fff" stroke-width="3"/>',
        "party": '<path d="M31 101h98v31H31z" fill="url(#warm)" stroke="url(#edge)" stroke-width="4"/><path d="m39 99 8-36h22l8 36m10 0 8-36h22l8 36" fill="url(#glass)" stroke="url(#edge)" stroke-width="4"/><path d="M49 53 42 26m37 27 5-31m30 31 10-25" stroke="url(#edge)" stroke-width="3"/><circle cx="41" cy="24" r="11" fill="url(#accent)"/><circle cx="84" cy="22" r="11" fill="url(#warm)"/><circle cx="126" cy="25" r="11" fill="url(#glass)"/>',
        "wedding": '<path d="M24 129h112" stroke="url(#edge)" stroke-width="5"/><path d="M42 129V78a38 38 0 0 1 76 0v51" fill="none" stroke="url(#accent)" stroke-width="8"/><path d="M57 129V82a23 23 0 0 1 46 0v47" fill="none" stroke="url(#glass)" stroke-width="6"/><path d="M80 61c-13 14-9 22 0 29 9-7 13-15 0-29Z" fill="url(#warm)"/><circle cx="49" cy="71" r="5" fill="url(#accent)"/><circle cx="111" cy="71" r="5" fill="url(#accent)"/>',
        "decor": '<path d="M25 123h111m-100 0V65h90v58" fill="none" stroke="url(#edge)" stroke-width="5"/><path d="M42 64c8-18 16-18 24 0m6 0c8-18 16-18 24 0m6 0c8-18 16-18 24 0" fill="none" stroke="url(#accent)" stroke-width="6" class="sway"/><path d="M50 90h58m-58 17h58" stroke="url(#glass)" stroke-width="7" stroke-linecap="round"/><circle cx="48" cy="51" r="7" fill="url(#warm)"/><circle cx="110" cy="50" r="7" fill="url(#warm)"/>',
        "catering": '<path d="M28 80h104l-11 54H39z" fill="url(#warm)" stroke="url(#edge)" stroke-width="5"/><ellipse cx="80" cy="80" rx="54" ry="17" fill="#fff" stroke="url(#edge)" stroke-width="5"/><circle cx="63" cy="77" r="11" fill="url(#accent)"/><circle cx="91" cy="75" r="13" fill="url(#glass)"/><path d="M46 53V36m68 17V36m-75 0h14m54 0h14" stroke="url(#edge)" stroke-width="5" stroke-linecap="round"/><path d="M61 49c9-15 29-15 38 0" fill="none" stroke="url(#accent)" stroke-width="4"/>',
        "filmmaking": '<rect x="30" y="63" width="94" height="67" rx="9" fill="url(#edge)"/><rect x="39" y="72" width="75" height="49" rx="4" fill="url(#glass)"/><path d="M43 57 63 43l18 16 18-16 19 15" fill="none" stroke="url(#accent)" stroke-width="7"/><path d="M67 130v10m24-10v10m-37 0h72" stroke="url(#edge)" stroke-width="5"/><circle cx="81" cy="95" r="16" fill="none" stroke="#fff" stroke-width="4"/>',
        "dj": '<rect x="27" y="71" width="107" height="59" rx="12" fill="url(#edge)" stroke="url(#edge)" stroke-width="4"/><circle cx="60" cy="99" r="19" fill="url(#glass)" stroke="#fff" stroke-width="4"/><circle cx="60" cy="99" r="5" fill="url(#accent)"/><circle cx="108" cy="99" r="19" fill="url(#glass)" stroke="#fff" stroke-width="4"/><circle cx="108" cy="99" r="5" fill="url(#accent)"/><path d="M46 60V37m69 23V37m-17 22V30" stroke="url(#accent)" stroke-width="5" stroke-linecap="round" class="pulse"/><path d="M34 51c10-9 20-9 30 0m44 0c10-9 20-9 30 0" fill="none" stroke="url(#glass)" stroke-width="4"/>',
        "conference": '<path d="M25 111h110m-100 0V67h90v44" fill="url(#warm)" stroke="url(#edge)" stroke-width="5"/><rect x="63" y="34" width="44" height="34" rx="5" fill="url(#glass)" stroke="url(#edge)" stroke-width="4"/><circle cx="46" cy="91" r="9" fill="#f4cfb4"/><circle cx="114" cy="91" r="9" fill="#f4cfb4"/><path d="M41 103h12m54 0h12m-40-37v40" stroke="url(#edge)" stroke-width="5"/><path d="M73 46h24m-24 8h16" stroke="#fff" stroke-width="3"/>',
        "balloons": '<path d="M35 53c0-20 15-32 29-32s29 12 29 32-19 43-29 43S35 73 35 53Zm48 8c0-17 13-28 25-28s25 11 25 28-16 37-25 37-25-20-25-37Z" fill="url(#warm)" stroke="url(#edge)" stroke-width="4"/><path d="m64 96-15 45m61-42 13 42m-76-27 43 0" stroke="url(#edge)" stroke-width="3"/><circle cx="53" cy="47" r="5" fill="#fff" opacity=".8"/><circle cx="106" cy="53" r="5" fill="#fff" opacity=".8"/>',
        "stage": '<path d="M25 91h110v41H25z" fill="url(#warm)" stroke="url(#edge)" stroke-width="5"/><path d="M34 82V42m92 40V42M34 52h92" stroke="url(#edge)" stroke-width="5"/><path d="m42 56 29 0-15 27zm76 0-29 0 15 27z" fill="url(#accent)" opacity=".8"/><circle cx="56" cy="89" r="5" fill="#fff"/><circle cx="104" cy="89" r="5" fill="#fff"/><path d="M52 132v9m56-9v9" stroke="url(#edge)" stroke-width="5"/>',
        "venue": '<path d="M23 76 80 27l57 49v61H23z" fill="url(#warm)" stroke="url(#edge)" stroke-width="5"/><path d="M44 88h22v24H44zm50 0h22v24H94z" fill="url(#glass)" stroke="url(#edge)" stroke-width="3"/><path d="M69 137V99h24v38" fill="#fff" stroke="url(#edge)" stroke-width="4"/><path d="M80 27V15m-8 8h16" stroke="url(#accent)" stroke-width="4"/>',
    }
    return drawings[kind]


def svg_document(category, service, animated):
    accent, tint, warm = PALETTES[category["slug"]]
    kind = SERVICE_KINDS[service["name"]]
    safe_name = esc(service["name"])
    short_id = slug(category["slug"] + "-" + service["name"])
    seed = sum(ord(char) for char in service["name"])
    duration = 2.8 + (seed % 13) / 10
    animation_css = ""
    if animated:
        animation_css = f"""
        <style>
          .drift {{ transform-box: fill-box; transform-origin: center; animation: drift {duration:.1f}s ease-in-out infinite; }}
          .tool {{ transform-box: fill-box; transform-origin: center; animation: sway {duration + 0.6:.1f}s ease-in-out infinite; }}
          .spark {{ animation: twinkle {duration - 0.3:.1f}s ease-in-out infinite; }}
          @keyframes drift {{ 0%,100% {{ transform: translateY(0); }} 50% {{ transform: translateY(-4px); }} }}
          @keyframes sway {{ 0%,100% {{ transform: rotate(-2deg); }} 50% {{ transform: rotate(2deg); }} }}
          @keyframes twinkle {{ 0%,100% {{ opacity: .42; }} 50% {{ opacity: 1; }} }}
          @media (prefers-reduced-motion: reduce) {{ .drift,.tool,.spark {{ animation: none !important; }} }}
        </style>
        """
    art = object_art(kind)
    if animated:
        art = art.replace('class="rotor"', 'class="rotor tool"').replace('class="roller"', 'class="roller tool"')
        art = art.replace('class="sway"', 'class="sway tool"').replace('class="wave"', 'class="wave tool"')
        art = art.replace('class="droplet"', 'class="droplet drift"').replace('class="spark"', 'class="spark"')
    svg = f"""<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 640 420" role="img" aria-labelledby="title-{short_id}">
  <title id="title-{short_id}">{safe_name} — SERVORA service illustration</title>
  {animation_css}
  <defs>
    <linearGradient id="accent" x1="0" y1="0" x2="1" y2="1"><stop stop-color="{accent}"/><stop offset="1" stop-color="{tint}"/></linearGradient>
    <linearGradient id="glass" x1="0" y1="0" x2="1" y2="1"><stop stop-color="#fff" stop-opacity=".96"/><stop offset="1" stop-color="{tint}"/></linearGradient>
    <linearGradient id="warm" x1="0" y1="0" x2="1" y2="1"><stop stop-color="#fff" stop-opacity=".92"/><stop offset="1" stop-color="{warm}"/></linearGradient>
    <linearGradient id="edge" x1="0" y1="0" x2="1" y2="1"><stop stop-color="#46534b"/><stop offset="1" stop-color="{accent}"/></linearGradient>
    <radialGradient id="halo"><stop stop-color="#fff" stop-opacity=".9"/><stop offset="1" stop-color="{tint}" stop-opacity="0"/></radialGradient>
    <filter id="shadow" x="-30%" y="-30%" width="160%" height="180%"><feGaussianBlur stdDeviation="9"/></filter>
  </defs>
  <rect width="640" height="420" rx="34" fill="#f7f5ef"/>
  <path d="M0 0h640v270c-92 35-176 12-276 30S135 355 0 301Z" fill="{tint}" opacity=".72"/>
  <ellipse cx="323" cy="196" rx="224" ry="176" fill="url(#halo)"/>
  <path d="M0 328c125-24 207 13 322-3s202-32 318-5v100H0Z" fill="#e6e2d8"/>
  <ellipse cx="293" cy="340" rx="196" ry="25" fill="#344936" opacity=".12" filter="url(#shadow)"/>
  <g class="drift">
    <rect x="100" y="91" width="330" height="246" rx="34" fill="#fff" opacity=".67"/>
    <path d="M122 278h285l-13 44H136z" fill="url(#warm)" opacity=".94"/>
    <ellipse cx="267" cy="316" rx="138" ry="18" fill="#344936" opacity=".13"/>
    <g transform="translate(144 132)">{art}</g>
  </g>
  <g transform="translate(424 116)">
    <ellipse cx="79" cy="224" rx="67" ry="13" fill="#344936" opacity=".13"/>
    <path d="m46 175-13 46m70-46 15 46" stroke="#45554c" stroke-width="15" stroke-linecap="round"/>
    <path d="M43 91c8-13 21-19 37-19s29 6 37 19l11 91H31z" fill="url(#accent)"/>
    <path d="M56 77c-8-18-5-41 8-51 9-8 24-9 34-1 13 11 15 35 5 53l-24 9z" fill="#f1c8a9"/>
    <path d="M56 49c0-24 15-36 34-31 12 3 18 15 17 29-7-7-14-10-21-9-7 12-17 17-30 16Z" fill="#4a423b"/>
    <path d="m37 104-31 47m107-47 26 37" stroke="#f1c8a9" stroke-width="13" stroke-linecap="round"/>
    <circle cx="76" cy="57" r="2.4" fill="#463e38"/><path d="M75 68q8 6 15 0" fill="none" stroke="#bd8170" stroke-width="2.5" stroke-linecap="round"/>
    <path d="m57 107 49 0" stroke="#fff" stroke-opacity=".6" stroke-width="4"/>
  </g>
  <g class="spark" fill="{accent}">
    <path d="m482 43 5 13 13 5-13 5-5 13-5-13-13-5 13-5z"/>
    <circle cx="118" cy="67" r="5"/><circle cx="539" cy="270" r="4"/>
  </g>
</svg>"""
    return "\n".join(line.rstrip() for line in svg.splitlines())


def main():
    catalog = json.loads(CATALOG_PATH.read_text(encoding="utf-8"))
    photo_manifest = json.loads(PHOTO_MANIFEST_PATH.read_text(encoding="utf-8"))
    photos = {
        (photo["category_slug"], photo["service_name"]): photo
        for photo in photo_manifest["images"]
    }
    OUTPUT_DIR.mkdir(parents=True, exist_ok=True)
    seen = set()
    for category in catalog["categories"]:
        category_fallback_path = ""
        for service in category["services"]:
            name = service["name"]
            if name in seen or name not in SERVICE_KINDS:
                raise ValueError(f"Missing or duplicate illustration mapping: {name}")
            photo = photos.get((category["slug"], name))
            if not photo:
                raise ValueError(f"Missing service photograph mapping: {category['slug']} / {name}")
            seen.add(name)
            base = slug(category["slug"] + "-" + name)
            animated_path = f"/src/assets/illustrations/services/{base}-animated.svg"
            fallback_path = f"/src/assets/illustrations/services/{base}-static.svg"
            if not category_fallback_path:
                category_fallback_path = fallback_path
            (OUTPUT_DIR / f"{base}-animated.svg").write_text(
                svg_document(category, service, True), encoding="utf-8"
            )
            (OUTPUT_DIR / f"{base}-static.svg").write_text(
                svg_document(category, service, False), encoding="utf-8"
            )
            service["animation_url"] = animated_path
            service["image_url"] = photo["image_url"]
            service["image_alt"] = photo["image_alt"]
        category["image"] = category_fallback_path
    if len(seen) != 78:
        raise ValueError(f"Expected 78 illustrations, found {len(seen)}")
    CATALOG_PATH.write_text(
        json.dumps(catalog, ensure_ascii=False, indent=2) + "\n", encoding="utf-8"
    )


if __name__ == "__main__":
    main()
