import {
  getSpecialty,
  haversineKm,
  isOpen24x7,
  isValidSpecialty,
  mapDiseaseToSpecialist,
} from "@/lib/specialties";
import type { DoctorFacility, PublicHelpline, SpecialtyId } from "@/lib/stream";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const UA = "GRAMIN-Health-Assistant/0.5 (community prototype; educational)";
const CACHE_TTL_MS = 10 * 60 * 1000;

type GeoResult = { lat: number; lon: number; label: string };
type CachedValue<T> = { until: number; data: T };

const geoCache = new Map<string, CachedValue<GeoResult | null>>();
const overpassCache = new Map<string, CachedValue<DoctorFacility[]>>();

function readCache<T>(map: Map<string, CachedValue<T>>, key: string): T | undefined {
  const hit = map.get(key);
  if (!hit) return undefined;
  if (hit.until < Date.now()) {
    map.delete(key);
    return undefined;
  }
  return hit.data;
}

function writeCache<T>(map: Map<string, CachedValue<T>>, key: string, data: T) {
  if (map.size > 120) {
    const oldest = map.keys().next().value;
    if (oldest) map.delete(oldest);
  }
  map.set(key, { until: Date.now() + CACHE_TTL_MS, data });
}

function safeHttps(raw?: string) {
  if (!raw) return undefined;
  try {
    const u = new URL(raw.startsWith("http") ? raw : "https://" + raw);
    return u.protocol === "https:" || u.protocol === "http:" ? u.href : undefined;
  } catch {
    return undefined;
  }
}

function cleanPhone(raw?: string) {
  if (!raw) return undefined;
  const first = raw.split(/[;,]/)[0].trim();
  const digits = first.replace(/[^\d+]/g, "");
  return digits.length >= 6 ? first : undefined;
}

function formatOsmSpeciality(raw?: string) {
  if (!raw) return "";
  return raw
    .split(/[;,]/)
    .map((s) =>
      s
        .trim()
        .replace(/_/g, " ")
        .replace(/\b\w/g, (c) => c.toUpperCase()),
    )
    .filter(Boolean)
    .slice(0, 3)
    .join(" · ");
}

async function geocodeVillage(q: string): Promise<GeoResult | null> {
  const key = q.trim().toLowerCase();
  const cached = readCache(geoCache, "fwd:" + key);
  if (cached !== undefined) return cached;
  try {
    const url =
      "https://nominatim.openstreetmap.org/search?" +
      new URLSearchParams({
        q: q.includes("india") ? q : `${q}, India`,
        countrycodes: "in",
        format: "json",
        limit: "1",
        addressdetails: "1",
      });
    const res = await fetch(url, {
      headers: { "User-Agent": UA },
      signal: AbortSignal.timeout(7000),
      cache: "no-store",
    });
    if (!res.ok) return null;
    const rows = (await res.json()) as Array<{
      lat: string;
      lon: string;
      display_name?: string;
      address?: Record<string, string>;
    }>;
    const hit = rows[0];
    if (!hit) {
      writeCache(geoCache, "fwd:" + key, null);
      return null;
    }
    const addr = hit.address || {};
    const label = [
      addr.village || addr.town || addr.suburb || addr.city || addr.county,
      addr.state_district || addr.state,
    ]
      .filter(Boolean)
      .slice(0, 2)
      .join(", ");
    const out: GeoResult = {
      lat: Number(hit.lat),
      lon: Number(hit.lon),
      label: label || hit.display_name?.split(",").slice(0, 2).join(",") || q,
    };
    writeCache(geoCache, "fwd:" + key, out);
    return out;
  } catch {
    return null;
  }
}

async function reverseGeocode(lat: number, lon: number): Promise<string> {
  const key = `rev:${lat.toFixed(3)},${lon.toFixed(3)}`;
  const cached = readCache(geoCache, key);
  if (cached) return cached.label;
  try {
    const url =
      "https://nominatim.openstreetmap.org/reverse?" +
      new URLSearchParams({
        lat: String(lat),
        lon: String(lon),
        format: "json",
        zoom: "13",
      });
    const res = await fetch(url, {
      headers: { "User-Agent": UA },
      signal: AbortSignal.timeout(5000),
      cache: "no-store",
    });
    if (!res.ok) return `${lat.toFixed(3)}, ${lon.toFixed(3)}`;
    const j = (await res.json()) as { address?: Record<string, string> };
    const a = j.address || {};
    const label =
      [a.village || a.town || a.suburb || a.city || a.county, a.state]
        .filter(Boolean)
        .slice(0, 2)
        .join(", ") || `${lat.toFixed(3)}, ${lon.toFixed(3)}`;
    writeCache(geoCache, key, { lat, lon, label });
    return label;
  } catch {
    return `${lat.toFixed(3)}, ${lon.toFixed(3)}`;
  }
}

type OverpassElement = {
  type: "node" | "way" | "relation";
  id: number;
  lat?: number;
  lon?: number;
  center?: { lat: number; lon: number };
  tags?: Record<string, string>;
};

async function fetchOverpass(
  lat: number,
  lon: number,
  radiusMeters: number,
): Promise<DoctorFacility[]> {
  const cacheKey = `${lat.toFixed(3)},${lon.toFixed(3)},${radiusMeters}`;
  const cached = readCache(overpassCache, cacheKey);
  if (cached) return cached;

  const query = `[out:json][timeout:14];(
    node["amenity"~"^(hospital|clinic|doctors|pharmacy)$"](around:${radiusMeters},${lat},${lon});
    way["amenity"~"^(hospital|clinic|doctors|pharmacy)$"](around:${radiusMeters},${lat},${lon});
    node["healthcare"~"^(doctor|clinic|hospital|centre)$"](around:${radiusMeters},${lat},${lon});
    way["healthcare"~"^(doctor|clinic|hospital|centre)$"](around:${radiusMeters},${lat},${lon});
  );out center body 60;`;

  const res = await fetch("https://overpass-api.de/api/interpreter", {
    method: "POST",
    headers: {
      "User-Agent": UA,
      "Content-Type": "application/x-www-form-urlencoded",
    },
    body: "data=" + encodeURIComponent(query),
    signal: AbortSignal.timeout(16000),
    cache: "no-store",
  });
  if (!res.ok) throw Error("overpass");
  const data = (await res.json()) as { elements?: OverpassElement[] };
  const elements = data.elements || [];

  const seen = new Set<string>();
  const facilities: DoctorFacility[] = [];
  for (const el of elements) {
    const tags = el.tags || {};
    const name = (tags.name || tags["name:en"] || tags["name:hi"] || "").trim();
    if (!name) continue;
    const fLat = el.lat ?? el.center?.lat;
    const fLon = el.lon ?? el.center?.lon;
    if (typeof fLat !== "number" || typeof fLon !== "number") continue;

    const dedupeKey = `${name.toLowerCase()}|${fLat.toFixed(3)}|${fLon.toFixed(3)}`;
    if (seen.has(dedupeKey)) continue;
    seen.add(dedupeKey);

    const kindRaw = (tags.amenity || tags.healthcare || "").toLowerCase();
    const facilityType: DoctorFacility["facilityType"] =
      kindRaw === "hospital"
        ? "Hospital"
        : kindRaw === "doctors" || kindRaw === "doctor"
          ? "Doctor"
          : kindRaw === "pharmacy"
            ? "Pharmacy"
            : "Clinic";

    const rawSpec = tags["healthcare:speciality"] || tags.speciality || "";
    const formattedSpec = formatOsmSpeciality(rawSpec);
    const village = [
      tags["addr:village"] || tags["addr:suburb"] || tags["addr:hamlet"],
      tags["addr:city"] || tags["addr:town"] || tags["addr:district"],
    ]
      .filter(Boolean)
      .slice(0, 2)
      .join(", ");

    const openingHours = tags.opening_hours?.trim() || undefined;
    const emergency = tags.emergency?.toLowerCase() === "yes";
    const phone = cleanPhone(tags.phone || tags["contact:phone"]);
    const website = safeHttps(tags.website || tags["contact:website"]);
    const osmUrl = `https://www.openstreetmap.org/${el.type}/${el.id}`;
    const mapsUrl = `https://www.google.com/maps/dir/?api=1&destination=${fLat},${fLon}`;

    facilities.push({
      id: `${el.type}-${el.id}`,
      name,
      facilityType,
      designationHint: formattedSpec || "",
      village,
      distanceKm: haversineKm(lat, lon, fLat, fLon),
      lat: fLat,
      lon: fLon,
      phone,
      openingHours,
      is24x7: isOpen24x7(openingHours, tags.emergency),
      emergency,
      website,
      osmUrl,
      mapsUrl,
      specialtyMatch: false,
    });
  }

  writeCache(overpassCache, cacheKey, facilities);
  return facilities;
}

async function fetchWikiThumbnail(title: string, lat: number, lon: number) {
  try {
    const searchUrl =
      "https://en.wikipedia.org/w/api.php?" +
      new URLSearchParams({
        action: "query",
        generator: "search",
        gsrsearch: title,
        gsrlimit: "1",
        prop: "pageimages|coordinates",
        piprop: "thumbnail",
        pithumbsize: "240",
        format: "json",
      });
    const res = await fetch(searchUrl, {
      headers: { "User-Agent": UA },
      signal: AbortSignal.timeout(4500),
      cache: "no-store",
    });
    if (!res.ok) return undefined;
    const data = (await res.json()) as {
      query?: {
        pages?: Record<
          string,
          {
            title?: string;
            thumbnail?: { source?: string };
            coordinates?: Array<{ lat: number; lon: number }>;
          }
        >;
      };
    };
    const page = Object.values(data.query?.pages || {})[0];
    if (!page?.thumbnail?.source) return undefined;
    const norm = (s: string) => s.toLowerCase().replace(/[^a-z0-9]/g, "");
    const tNorm = norm(title);
    const pNorm = norm(page.title || "");
    const coord = page.coordinates?.[0];
    const closeEnough = coord ? haversineKm(lat, lon, coord.lat, coord.lon) <= 15 : false;
    const nameMatch =
      pNorm.length >= 6 && (tNorm.includes(pNorm) || pNorm.includes(tNorm.slice(0, 12)));
    if (!closeEnough && !nameMatch) return undefined;
    if (!nameMatch) return undefined;
    return safeHttps(page.thumbnail.source);
  } catch {
    return undefined;
  }
}

function buildHelplines(specialty: SpecialtyId): PublicHelpline[] {
  const list: PublicHelpline[] = [
    {
      id: "esanjeevani",
      title: ["eSanjeevani OPD (Free Govt. Doctors)", "ई-संजीवनी ओपीडी (निःशुल्क सरकारी डॉक्टर)"],
      subtitle: [
        "Ministry of Health & Family Welfare — online video consultation with real MBBS & specialist doctors.",
        "स्वास्थ्य मंत्रालय — असली एमबीबीएस और विशेषज्ञ डॉक्टरों से निःशुल्क ऑनलाइन परामर्श।",
      ],
      hours: ["Official online OPD", "आधिकारिक ऑनलाइन ओपीडी"],
      actionLabel: ["Open portal", "पोर्टल खोलें"],
      href: "https://esanjeevani.mohfw.gov.in/",
      external: true,
    },
    {
      id: "helpline-104",
      title: ["104 Health Helpline", "104 स्वास्थ्य हेल्पलाइन"],
      subtitle: [
        "Free medical guidance and PHC/clinic information (active in most Indian states).",
        "निःशुल्क चिकित्सा सलाह और नजदीकी स्वास्थ्य केंद्र की जानकारी (कई राज्यों में उपलब्ध)।",
      ],
      hours: ["24×7 (state-dependent)", "24×7 (राज्य अनुसार)"],
      actionLabel: ["Call 104", "104 कॉल करें"],
      href: "tel:104",
    },
  ];
  if (specialty === "mental") {
    list.unshift({
      id: "tele-manas",
      title: ["Tele-MANAS Mental Health", "टेली-मानस मानसिक स्वास्थ्य"],
      subtitle: [
        "Govt. of India free confidential doctors & counselors for stress, anxiety, sleep, or crisis.",
        "तनाव, चिंता, नींद या मानसिक सहायता के लिए निःशुल्क व गोपनीय सरकारी डॉक्टर/परामर्शदाता।",
      ],
      hours: ["24×7 free", "24×7 निःशुल्क"],
      actionLabel: ["Call 14416", "14416 कॉल करें"],
      href: "tel:14416",
    });
  }
  return list;
}

export async function GET(req: Request) {
  const p = new URL(req.url).searchParams;
  const q = (p.get("q") || "").trim();
  const disease = (p.get("disease") || "").trim();
  const rawSpec = (p.get("specialty") || "").trim();
  const open24 = p.get("open24") === "1";
  const latParam = p.get("lat");
  const lonParam = p.get("lon");

  if (q.length > 140 || disease.length > 200) {
    return Response.json({ error: "Invalid query" }, { status: 400 });
  }

  let lat = latParam !== null ? Number(latParam) : NaN;
  let lon = lonParam !== null ? Number(lonParam) : NaN;
  let locationLabel = "";

  if (Number.isFinite(lat) && Number.isFinite(lon)) {
    if (lat < -90 || lat > 90 || lon < -180 || lon > 180) {
      return Response.json({ error: "Invalid coordinates" }, { status: 400 });
    }
    locationLabel = await reverseGeocode(lat, lon);
  } else if (q) {
    const geo = await geocodeVillage(q);
    if (!geo) {
      return Response.json(
        {
          error: "Location not found",
          helplines: buildHelplines(isValidSpecialty(rawSpec) ? rawSpec : "general"),
        },
        { status: 404, headers: { "Cache-Control": "no-store" } },
      );
    }
    lat = geo.lat;
    lon = geo.lon;
    locationLabel = geo.label;
  } else {
    return Response.json(
      { error: "Provide a village/town/PIN or GPS location." },
      { status: 400 },
    );
  }

  const baseSpec: SpecialtyId = isValidSpecialty(rawSpec) ? rawSpec : "general";
  const hint = disease
    ? mapDiseaseToSpecialist(disease, baseSpec)
    : mapDiseaseToSpecialist("", baseSpec);
  const spec = getSpecialty(hint.specialty);

  const requestedRadius = Number(p.get("radius") || 15000);
  const startRadius = Number.isFinite(requestedRadius)
    ? Math.min(50000, Math.max(3000, requestedRadius))
    : 15000;
  const radii = [startRadius, 30000, 50000].filter(
    (r, idx, arr) => r >= startRadius && arr.indexOf(r) === idx,
  );

  let rawFacilities: DoctorFacility[] = [];
  let radiusUsed = startRadius;
  try {
    for (const r of radii) {
      radiusUsed = r;
      rawFacilities = await fetchOverpass(lat, lon, r);
      const relevant = open24
        ? rawFacilities.filter((f) => f.is24x7 === true || f.emergency)
        : rawFacilities.filter((f) => f.facilityType !== "Pharmacy");
      const target = open24 ? 2 : 4;
      if (relevant.length >= target || r === radii[radii.length - 1]) break;
    }
  } catch {
    return Response.json(
      {
        error: "Directory temporarily unavailable",
        locationLabel,
        specialistHint: hint,
        helplines: buildHelplines(hint.specialty),
      },
      { status: 503, headers: { "Cache-Control": "no-store" } },
    );
  }

  const specWords = spec.osmTags.map((w) => w.toLowerCase());
  const ranked = rawFacilities
    .map((f) => {
      const hay = `${f.name} ${f.designationHint}`.toLowerCase();
      const specialtyMatch =
        spec.id !== "general" && specWords.some((w) => hay.includes(w));
      return { ...f, specialtyMatch };
    })
    .filter((f) => (!open24 ? true : f.is24x7 === true || f.emergency))
    .sort((a, b) => {
      if (a.specialtyMatch !== b.specialtyMatch) return a.specialtyMatch ? -1 : 1;
      const aCare = a.facilityType === "Pharmacy" ? 1 : 0;
      const bCare = b.facilityType === "Pharmacy" ? 1 : 0;
      if (aCare !== bCare) return aCare - bCare;
      if (a.is24x7 === true && b.is24x7 !== true) return -1;
      if (b.is24x7 === true && a.is24x7 !== true) return 1;
      return a.distanceKm - b.distanceKm;
    })
    .slice(0, 18);

  // Attach real Wikimedia thumbnails only for the top few named Hospitals/Clinics.
  const imgTargets = ranked
    .filter((f) => f.facilityType === "Hospital" || f.facilityType === "Clinic")
    .slice(0, 5);
  await Promise.all(
    imgTargets.map(async (f) => {
      const img = await fetchWikiThumbnail(f.name, f.lat, f.lon);
      if (img) f.imageUrl = img;
    }),
  );

  return Response.json(
    {
      locationLabel,
      radiusKm: Math.round(radiusUsed / 1000),
      source: "OpenStreetMap (Overpass & Nominatim)",
      specialistHint: hint,
      totalFound: ranked.length,
      facilities: ranked,
      helplines: buildHelplines(hint.specialty),
      note:
        "Real community-mapped records from OpenStreetMap. Missing phone numbers, specialties, or hours are shown honestly as unlisted.",
    },
    { headers: { "Cache-Control": "private, max-age=120" } },
  );
}
