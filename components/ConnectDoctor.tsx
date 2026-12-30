"use client";
import { useState, useEffect, useRef } from "react";
import {
  MapPin,
  Search,
  PhoneCall,
  ExternalLink,
  Navigation,
  X,
  Stethoscope,
  Clock,
  Building2,
} from "lucide-react";
import {
  SPECIALTIES,
  type SpecialistHint,
  type SpecialtyId,
} from "@/lib/specialties";
import type { DoctorFacility, PublicHelpline } from "@/lib/stream";
import type { Lang } from "./Voice";

type DoctorPayload = {
  locationLabel?: string;
  radiusKm?: number;
  source?: string;
  specialistHint?: SpecialistHint;
  totalFound?: number;
  facilities?: DoctorFacility[];
  helplines?: PublicHelpline[];
  note?: string;
  error?: string;
};

function FacilityThumb({
  src,
  type,
}: {
  src?: string;
  type: DoctorFacility["facilityType"];
}) {
  const [broken, setBroken] = useState(false);
  if (!src || broken) {
    return (
      <div className={"doc-thumb fallback " + type.toLowerCase()} aria-hidden="true">
        {type === "Hospital" ? <Building2 /> : <Stethoscope />}
      </div>
    );
  }
  return (
    <img
      src={src}
      alt=""
      className="doc-thumb"
      loading="lazy"
      referrerPolicy="no-referrer"
      onError={() => setBroken(true)}
    />
  );
}

const DEFAULT_HELPLINES: PublicHelpline[] = [
  {
    id: "esanjeevani",
    title: ["eSanjeevani OPD (Free Govt. Doctors)", "ई-संजीवनी ओपीडी (निःशुल्क सरकारी डॉक्टर)"],
    subtitle: [
      "Ministry of Health & Family Welfare — free online video consultation with real MBBS & specialist doctors.",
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

export function ConnectDoctor({
  l,
  initialSpecialty,
  initialDisease,
  onClose,
}: {
  l: Lang;
  initialSpecialty: SpecialtyId;
  initialDisease: string;
  onClose: () => void;
}) {
  const [village, setVillage] = useState("");
  const [disease, setDisease] = useState(initialDisease);
  const [specialty, setSpecialty] = useState<SpecialtyId>(initialSpecialty);
  const [open24, setOpen24] = useState(false);
  const [coords, setCoords] = useState<{ lat: number; lon: number } | null>(null);
  const [loading, setLoading] = useState(false);
  const [locating, setLocating] = useState(false);
  const [error, setError] = useState("");
  const [data, setData] = useState<DoctorPayload | null>(null);
  const abortRef = useRef<AbortController | null>(null);

  useEffect(() => () => abortRef.current?.abort(), []);

  async function lookup(opts?: {
    lat?: number;
    lon?: number;
    q?: string;
    spec?: SpecialtyId;
    midnight?: boolean;
  }) {
    const q = (opts?.q ?? village).trim();
    const lat = opts?.lat ?? coords?.lat;
    const lon = opts?.lon ?? coords?.lon;
    const spec = opts?.spec ?? specialty;
    const midnight = opts?.midnight ?? open24;
    if (!q && (lat === undefined || lon === undefined)) {
      setError(
        l
          ? "अपना गाँव/शहर/पिन कोड लिखें या लोकेशन बटन दबाएँ।"
          : "Enter your village, town, or PIN code, or tap Use GPS.",
      );
      return;
    }

    abortRef.current?.abort();
    const c = (abortRef.current = new AbortController());
    setLoading(true);
    setError("");

    const params = new URLSearchParams({ specialty: spec });
    if (disease.trim()) params.set("disease", disease.trim());
    if (midnight) params.set("open24", "1");
    if (q && opts?.lat === undefined) params.set("q", q);
    else if (lat !== undefined && lon !== undefined) {
      params.set("lat", String(lat));
      params.set("lon", String(lon));
    }

    try {
      const res = await fetch("/api/doctors?" + params.toString(), {
        signal: c.signal,
        cache: "no-store",
      });
      const json = (await res.json()) as DoctorPayload;
      if (c.signal.aborted) return;
      if (!res.ok) {
        setData(json.helplines ? json : null);
        setError(
          json.error === "Location not found"
            ? l
              ? "यह गाँव या शहर नहीं मिला। नजदीकी जिला या पिन कोड लिखें।"
              : "Location not found. Try a nearby town, district, or PIN code."
            : l
              ? "डायरेक्टरी अभी उपलब्ध नहीं है। आप नीचे दी गई सरकारी ऑनलाइन सेवा का उपयोग कर सकते हैं।"
              : "Directory is temporarily unavailable. You can still use the free official services below.",
        );
      } else {
        setData(json);
      }
    } catch {
      if (!c.signal.aborted) {
        setError(
          l
            ? "कनेक्शन में समस्या। फिर से कोशिश करें।"
            : "Connection error. Please try again.",
        );
      }
    } finally {
      if (!c.signal.aborted) setLoading(false);
    }
  }

  function useGps() {
    if (!navigator.geolocation) {
      setError(
        l
          ? "जीपीएस उपलब्ध नहीं है। अपना गाँव या पिन कोड लिखें।"
          : "GPS is unavailable. Type your village or PIN code instead.",
      );
      return;
    }
    setLocating(true);
    setError("");
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setLocating(false);
        const next = { lat: pos.coords.latitude, lon: pos.coords.longitude };
        setCoords(next);
        setVillage("");
        void lookup({ lat: next.lat, lon: next.lon, q: "" });
      },
      () => {
        setLocating(false);
        setError(
          l
            ? "लोकेशन की अनुमति नहीं मिली। गाँव, शहर या पिन कोड लिखें।"
            : "Location permission denied. Type your village, town, or PIN code.",
        );
      },
      { enableHighAccuracy: false, timeout: 10000, maximumAge: 60000 },
    );
  }

  const helplines = data?.helplines || DEFAULT_HELPLINES;

  return (
    <section className="connect-panel" aria-label={l ? "डॉक्टर से जुड़ें" : "Connect Doctor"}>
      <div className="row spread connect-head">
        <div>
          <h2>
            <Stethoscope />
            {l ? "असली डॉक्टर से जुड़ें" : "Connect with real doctors"}
          </h2>
          <p>
            {l
              ? "अपनी लोकेशन या गाँव के पास के असली अस्पताल, क्लिनिक और सरकारी टेलीमेडिसिन सेवाएँ खोजें।"
              : "Find real mapped hospitals, clinics, and free public telemedicine near your village or location."}
          </p>
        </div>
        <button
          type="button"
          className="close-inline"
          onClick={onClose}
          aria-label={l ? "बंद करें" : "Close"}
        >
          <X />
        </button>
      </div>

      <div className="helpline-grid">
        {helplines.map((h) => (
          <div className="helpline-card" key={h.id}>
            <div>
              <span className="hp-badge">{h.hours[l]}</span>
              <strong>{h.title[l]}</strong>
              <p>{h.subtitle[l]}</p>
            </div>
            <a
              className="soft"
              href={h.href}
              {...(h.external ? { target: "_blank", rel: "noreferrer" } : {})}
            >
              {h.external ? <ExternalLink /> : <PhoneCall />}
              {h.actionLabel[l]}
            </a>
          </div>
        ))}
      </div>

      <form
        className="connect-form"
        onSubmit={(e) => {
          e.preventDefault();
          setCoords(null);
          void lookup({ q: village });
        }}
      >
        <div className="connect-row">
          <div className="connect-input">
            <Search />
            <input
              value={village}
              onChange={(e) => {
                setVillage(e.target.value);
                if (coords) setCoords(null);
              }}
              placeholder={
                l
                  ? "गाँव, शहर, ब्लॉक या पिन कोड (जैसे Ranchi)"
                  : "Village, town, block, or PIN (e.g. Ranchi)"
              }
              aria-label={l ? "गाँव या शहर" : "Village or town"}
            />
          </div>
          <button
            type="button"
            className="soft"
            onClick={useGps}
            disabled={locating || loading}
          >
            <MapPin />
            {locating
              ? l
                ? "खोज रहे हैं…"
                : "Locating…"
              : l
                ? "मेरी लोकेशन"
                : "Use GPS"}
          </button>
        </div>

        <div className="connect-row">
          <div className="connect-input">
            <Stethoscope />
            <input
              value={disease}
              onChange={(e) => setDisease(e.target.value)}
              placeholder={
                l
                  ? "लक्षण या बीमारी (जैसे बुखार, त्वचा पर दाने)"
                  : "Disease or symptom (e.g. fever, skin rash)"
              }
              aria-label={l ? "बीमारी या लक्षण" : "Disease or symptom"}
            />
          </div>
          <button
            type="button"
            className={"soft midnight-btn " + (open24 ? "active" : "")}
            aria-pressed={open24}
            onClick={() => {
              const next = !open24;
              setOpen24(next);
              if (data || village.trim() || coords) {
                void lookup({ midnight: next });
              }
            }}
          >
            <Clock />
            {l ? "24×7 / रात" : "24×7 / Night"}
          </button>
          <button type="submit" className="primary search-btn" disabled={loading}>
            {loading ? (l ? "खोज जारी…" : "Searching…") : l ? "खोजें" : "Search"}
          </button>
        </div>

        <div className="spec-strip compact" role="group" aria-label={l ? "विशेषज्ञ चुनें" : "Specialty"}>
          {SPECIALTIES.map((s) => (
            <button
              type="button"
              key={s.id}
              aria-pressed={specialty === s.id}
              onClick={() => {
                setSpecialty(s.id);
                if (village.trim() || coords) {
                  void lookup({ spec: s.id });
                }
              }}
            >
              {s.label[l]}
            </button>
          ))}
        </div>
      </form>

      {error && (
        <div className="chatError" role="alert">
          <span>{error}</span>
        </div>
      )}

      {data?.specialistHint && (
        <div className="spec-hint-bar">
          <strong>{data.specialistHint.designation[l]}</strong>
          <span>{data.specialistHint.reason[l]}</span>
        </div>
      )}

      {loading ? (
        <p className="shimmer doc-status">
          {l
            ? "OpenStreetMap से वास्तविक अस्पताल और क्लिनिक खोजे जा रहे हैं…"
            : "Searching real mapped hospitals & clinics on OpenStreetMap…"}
        </p>
      ) : data?.facilities ? (
        <>
          <p className="doc-status">
            {l
              ? `${data.locationLabel} के ${data.radiusKm} किमी दायरे में ${data.facilities.length} वास्तविक स्थान मिले · स्रोत: ${data.source}`
              : `${data.facilities.length} real mapped ${data.facilities.length === 1 ? "facility" : "facilities"} within ${data.radiusKm} km of ${data.locationLabel} · Source: ${data.source}`}
          </p>

          {data.facilities.length === 0 ? (
            <p className="doc-empty">
              {open24
                ? l
                  ? "इस क्षेत्र में 24×7 चिह्नित केंद्र नहीं मिले। 24×7 फ़िल्टर हटाएँ या निःशुल्क eSanjeevani OPD से ऑनलाइन डॉक्टर से बात करें।"
                  : "No facilities tagged 24/7 were found here. Turn off 24×7 filter to see all nearby clinics, or use free eSanjeevani OPD."
                : l
                  ? "इस क्षेत्र में अभी कम मैप डेटा उपलब्ध है। नजदीकी बड़ा शहर लिखें या eSanjeevani OPD का उपयोग करें।"
                  : "No mapped facilities found yet. Try a nearby town or district, or use free eSanjeevani OPD."}
            </p>
          ) : (
            <div className="doc-grid">
              {data.facilities.map((f) => (
                <article className="doc-card" key={f.id}>
                  <div className="doc-main">
                    <FacilityThumb src={f.imageUrl} type={f.facilityType} />
                    <div className="doc-info">
                      <div className="doc-badges">
                        <span className="otctag">{f.facilityType}</span>
                        {f.specialtyMatch && (
                          <span className="matchpill high">
                            {l ? "विशेषज्ञ मेल" : "Specialty match"}
                          </span>
                        )}
                        <span
                          className={
                            "hour-pill " +
                            (f.is24x7 === true ? "open" : "unknown")
                          }
                        >
                          {f.is24x7 === true
                            ? "24×7"
                            : f.openingHours
                              ? f.openingHours.slice(0, 26)
                              : l
                                ? "समय दर्ज नहीं"
                                : "Hours unlisted"}
                        </span>
                      </div>
                      <h3>{f.name}</h3>
                      <p className="doc-meta">
                        {f.designationHint
                          ? f.designationHint
                          : l
                            ? "विशेषता OpenStreetMap पर दर्ज नहीं"
                            : "Specialty unlisted on OpenStreetMap"}
                      </p>
                      <p className="doc-loc">
                        <MapPin />
                        <span>
                          {f.distanceKm} km
                          {f.village ? ` · ${f.village}` : ""}
                        </span>
                      </p>
                    </div>
                  </div>
                  <div className="doc-actions">
                    {f.phone ? (
                      <a className="soft" href={"tel:" + f.phone.replace(/[^\d+]/g, "")}>
                        <PhoneCall />
                        {f.phone}
                      </a>
                    ) : (
                      <span className="no-phone">
                        {l ? "नंबर दर्ज नहीं" : "Phone unlisted"}
                      </span>
                    )}
                    <a
                      className="more"
                      href={f.mapsUrl}
                      target="_blank"
                      rel="noreferrer"
                    >
                      <Navigation />
                      {l ? "दिशा" : "Directions"}
                    </a>
                    <a
                      className="more"
                      href={f.osmUrl}
                      target="_blank"
                      rel="noreferrer"
                    >
                      OSM <ExternalLink />
                    </a>
                  </div>
                </article>
              ))}
            </div>
          )}

          <p className="doc-disclaimer">
            {l
              ? "सत्यापित सामुदायिक डेटा (OpenStreetMap)। कोई नकली डॉक्टर, रेटिंग या नंबर नहीं जोड़ा गया है। जाने से पहले कॉल करके समय की पुष्टि करें।"
              : "Real community-mapped OpenStreetMap data — zero mock doctors, ratings, or phone numbers. Verify timings by phone before traveling."}
          </p>
        </>
      ) : null}
    </section>
  );
}
