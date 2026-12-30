import { useState, useRef, useEffect } from "react";
import { PhoneCall, MapPin, Copy, Share2, ExternalLink } from "lucide-react";
import { Listen, type Lang } from "./Voice";
export function Emergency({ l }: { l: Lang }) {
  const [point, locate] = useState<GeolocationPosition>(),
    [state, status] = useState(""),
    [note, setNote] = useState("");
  const attempt = useRef(0);
  useEffect(
    () => () => {
      attempt.current++;
    },
    [],
  );
  function get() {
    const id = ++attempt.current;
    status("loading");
    setNote("");
    locate(undefined);
    if (!navigator.geolocation) {
      status("error");
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (p) => {
        if (id === attempt.current) {
          locate(p);
          status("");
        }
      },
      (e) => {
        if (id === attempt.current) status(e.code === 1 ? "denied" : "error");
      },
      { enableHighAccuracy: true, timeout: 10000, maximumAge: 0 },
    );
  }
  const coords = point
    ? [point.coords.latitude, point.coords.longitude]
        .map((x) => x.toFixed(6))
        .join(", ")
    : "";
  const text =
    ["I need help. My location", "मुझे मदद चाहिए। मेरा स्थान"][l] +
    " — https://maps.google.com/?q=" +
    coords.replace(" ", "");
  const info = [
    "In India, call 112 now for emergency medical, police or fire assistance. Give your location and describe what happened. Do not wait for GPS.",
    "भारत में आपात स्थिति में एम्बुलेंस, पुलिस या अग्निशमन सहायता के लिए अभी एक एक दो पर कॉल करें। अपनी जगह और घटना के बारे में बताएं। जीपीएस का इंतज़ार न करें।",
  ][l];
  async function share(copy: boolean) {
    try {
      if (copy) {
        await navigator.clipboard.writeText(text);
        setNote("copied");
      } else await navigator.share({ text });
    } catch (e) {
      if ((e as Error).name !== "AbortError") setNote("error");
    }
  }
  return (
    <div className="em-grid">
      <article className="panel alert">
        <img src="/service-3.webp" width="108" alt="" />
        <h1>{["Emergency help", "आपात सहायता"][l]}</h1>
        <p>{info}</p>
        <a className="primary red" href="tel:112">
          <PhoneCall />
          {["Call 112", "112 पर कॉल करें"][l]}
        </a>
        <p className="muted">
          {
            [
              "Opens your dialer on a supported phone. No call or alert has been sent.",
              "फ़ोन पर डायलर खुलेगा। अभी कोई कॉल या संदेश नहीं भेजा गया है।",
            ][l]
          }
        </p>
        <div className="row">
          <Listen text={info} l={l} />
          <a
            href="https://www.mha.gov.in/emergency-response-support-system-erss/"
            target="_blank"
            rel="noreferrer"
          >
            {["Official source", "आधिकारिक स्रोत"][l]} <ExternalLink />
          </a>
        </div>
      </article>
      <article className="panel">
        <MapPin className="big" />
        <h2>{["Share your location", "अपना स्थान साझा करें"][l]}</h2>
        <p>
          {
            [
              "Only share with someone you trust. GRAMIN does not send your coordinates to its server.",
              "केवल भरोसेमंद व्यक्ति से साझा करें। ग्रामीन आपके निर्देशांक अपने सर्वर पर नहीं भेजता।",
            ][l]
          }
        </p>
        <button
          className="primary"
          disabled={state === "loading"}
          onClick={get}
        >
          <MapPin />
          {state === "loading"
            ? ["Locating…", "स्थान खोज रहे हैं…"][l]
            : point
              ? ["Refresh location", "फिर से खोजें"][l]
              : ["Use my location", "मेरा स्थान खोजें"][l]}
        </button>
        <div role="status">
          {state === "denied" ? (
            <p>
              {
                [
                  "Permission denied. Enable location in site settings, or describe a nearby landmark by phone.",
                  "स्थान की अनुमति नहीं मिली। सेटिंग्स में अनुमति दें या कॉल पर पास की पहचान बताएं।",
                ][l]
              }
            </p>
          ) : state === "error" ? (
            <p>
              {
                [
                  "Location unavailable. Describe a nearby landmark by phone.",
                  "स्थान नहीं मिला। कॉल पर पास की पहचान बताएं।",
                ][l]
              }
            </p>
          ) : (
            point && (
              <>
                <h3>{coords}</h3>
                <p>
                  ± {Math.ceil(point.coords.accuracy)} m ·{" "}
                  {new Date(point.timestamp).toLocaleTimeString()}
                </p>
                <div className="row">
                  <button className="soft" onClick={() => share(true)}>
                    <Copy />
                    {["Copy map link", "लिंक कॉपी करें"][l]}
                  </button>
                  {typeof navigator.share === "function" && (
                    <button className="soft" onClick={() => share(false)}>
                      <Share2 />
                      {["Share", "साझा करें"][l]}
                    </button>
                  )}
                </div>
                <p>
                  {note === "copied"
                    ? ["Copied", "कॉपी किया गया"][l]
                    : note === "error"
                      ? [
                          "Copy the coordinates above manually.",
                          "ऊपर के निर्देशांक खुद कॉपी करें।",
                        ][l]
                      : ""}
                </p>
              </>
            )
          )}
        </div>
      </article>
    </div>
  );
}
