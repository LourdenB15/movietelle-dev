"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { usePublicHrefFromPath } from "@/hooks/use-public-href";
import { formatTime24 } from "@/lib/dates";
import { hostDeskHref } from "@/lib/host-desk-path";
import { FooterYear } from "./footer-year";

function formatCebuTime(): string {
  try {
    return formatTime24(new Date()) + " PHT";
  } catch {
    return "--:-- PHT";
  }
}

export function PublicFooter() {
  const [cebuClock, setCebuClock] = useState("--:-- PHT");
  const publicHref = usePublicHrefFromPath();

  useEffect(() => {
    const update = () => setCebuClock(formatCebuTime());
    update();
    const timer = window.setInterval(update, 30_000);
    return () => window.clearInterval(timer);
  }, []);

  return (
    <div className="editorial-footer-wrap">
      <svg
        className="rooftop-container-cap"
        viewBox="0 0 1440 130"
        preserveAspectRatio="none"
        aria-hidden="true"
      >
        <path
          d="M-4,132 L-4,104 L210,104 L325,56 L455,104 L640,104 L740,60 L860,104 L1045,104 L1165,52 L1295,104 L1444,104 L1444,132 Z"
          fill="#d9cabe"
        />
        <rect x="460" y="34" width="22" height="40" fill="#cbb9ac" />
        <rect
          x="456"
          y="31"
          width="30"
          height="4"
          rx="1"
          fill="#b38885"
          opacity="0.72"
        />
        <path
          d="M-4,132 L-4,112 L270,112 L418,38 L566,112 L845,112 L975,46 L1105,112 L1444,112 L1444,132 Z"
          fill="#ece2da"
        />
        <path
          d="M270,112 L418,38 L566,112 M845,112 L975,46 L1105,112"
          fill="none"
          stroke="#c4b0a2"
          strokeWidth="1.5"
          vectorEffect="non-scaling-stroke"
          strokeLinejoin="round"
          strokeLinecap="round"
          opacity="0.88"
        />
        <rect
          x="407"
          y="72"
          width="9"
          height="15"
          rx="1"
          fill="#b38885"
          opacity="0.52"
        />
        <rect
          x="420"
          y="72"
          width="9"
          height="15"
          rx="1"
          fill="#b38885"
          opacity="0.52"
        />
        <rect
          x="965"
          y="76"
          width="8"
          height="13"
          rx="1"
          fill="#b38885"
          opacity="0.46"
        />
        <rect
          x="977"
          y="76"
          width="8"
          height="13"
          rx="1"
          fill="#b38885"
          opacity="0.46"
        />
      </svg>

      <footer className="unified-footer">
        <div className="pub-container">
          <div className="footer-top-band">
            <div className="footer-top-left">
              <p className="section-kicker">Direct reservations</p>
              <h2 className="footer-invite-h2">
                Cebu IT Park <em>&amp; Mactan</em>
              </h2>
              <p className="footer-promise-strip">
                Book direct with independent hosts—transparent rates, 30%
                deposit option, and 24/7 keyless check-in.
              </p>
              <div className="footer-invite-actions">
                <Link href={publicHref("/search")} className="btn-primary">
                  Check availability
                </Link>
              </div>
            </div>
          </div>

          <div className="footer-directory">
            <div className="fcol-brand">
              <div className="footer-brand-row">
                <span className="footer-s-badge">
                  <svg
                    xmlns="http://www.w3.org/2000/svg"
                    viewBox="0 0 324 706"
                    role="img"
                    aria-label="MovieTelle S Mark"
                  >
                    <g fill="currentColor">
                      <path d="M240.52,32.25c1.24,1.19,2.36,2.44,3.48,3.75c.49,.52,.98,1.05,1.49,1.59c11.14,12.22,12.28,26.8,11.67,42.62c-.24,4.25-.77,8.43-1.38,12.64c-.13,.9-.26,1.8-.4,2.72c-1.51,9.94-3.79,19.67-6.19,29.43c-.45,1.85-.9,3.7-1.35,5.55c-8.46,34.75-8.46,34.75-14.15,46.96c-.78,1.68-1.51,3.38-2.24,5.09c-2.85,6.52-5.99,12.64-10.01,18.53c-.35,.52-.71,1.04-1.07,1.57c-3.09,4.35-7.04,9.02-12.43,10.3c-3.8,0-5.03-.59-7.94-3c-1-1.87-1-1.87-1-4c1.38-2.5,1.38-2.5,3-5c1.24-3.63,1.17-7.25,1.21-11.05c.03-1.41,.06-2.83,.09-4.25c.04-2.21,.07-4.41,.1-6.61c.11-8.06,.51-15.91,1.94-23.85c.12-.66,.23-1.31,.35-1.98c.98-4.94,2.72-8.31,6.01-12.17c3.51-5.63,2.5-13.91,2.54-20.33c0-.27,0-.27,.01-1.62c.02-2.84,.04-5.68,.05-8.52c0-2.31,.02-4.62,.06-6.93c.49-36.33,.49-36.33-9.36-48.69c-2.2-2.2-4.49-4.16-7-6c.29,.4,.59,.8,.89,1.22c1.27,2.03,2.06,4.02,2.86,6.28c.14,.39,.14,.39,.86,2.34C203,61,203,61,202.08,62.78c-.36,.4-.71,.81-1.08,1.22c-.2-.58-.39-1.16-.59-1.76c-2.69-7.01-6.34-10.63-12.98-14.05c-1.49-.59-2.85-.93-4.43-1.19c-.28-.05-.28-.05-1.73-.29C171.02,45.89,159.88,52.96,152,59c-1.73,1.58-3.33,3.18-4.88,4.93C146,65,146,65,144,65c-.26,.58-.52,1.16-.79,1.76c-1.3,2.41-2.76,4.07-4.65,6.05C113.65,100.13,94.48,139.14,90,176c-.11,.9-.22,1.8-.34,2.73c-2.96,29,2.08,57.03,19.57,80.85c1.74,2.37,3.38,4.8,5.02,7.23c9.75,14.05,21.82,26.52,35.19,37.13c2.32,1.84,4.51,3.8,6.69,5.81c4.81,4.34,9.97,8.2,15.14,12.11c6.49,4.92,12.81,10.02,19.1,15.18c2.26,1.85,4.53,3.67,6.85,5.45c.48,.37,.95,.73,1.44,1.11c1.24,.95,2.48,1.88,3.72,2.81c.53,.53,1.07,1.05,1.62,1.59c0,.99,0,1.98,0,3c-7.01-4.65-13.96-9.38-20.89-14.14c-5.34-3.67-10.71-7.28-16.11-10.86c3.26,4.34,6.96,8,10.94,11.69c.66,.61,1.32,1.23,2,1.86c10.5,9.64,22.08,18.6,34.62,25.45c4.03,2.23,7.66,5,11.36,7.73c2.7,2,5.44,3.95,8.19,5.89C246.46,387.37,258.1,396.48,269,407c.47,.46,.95,.91,1.44,1.39c.45,.43,.89,.87,1.35,1.32c.4,.39,.79,.77,1.2,1.17c1.39,1.54,2.23,3.21,3.01,5.12c.66,0,1.32,0,2,0c.38,.65,.75,1.3,1.14,1.98c2.68,4.6,5.29,8.88,8.98,12.77C289,432,289,432,289,435c.66,0,1.32,0,2,0c7.71,17.18,7.71,17.18,10,25c.33,1.07,.66,2.13,.99,3.2c8.7,28.47,6.18,58.81-2.26,87.1C299,553,299,553,299,556c.99-.99,1.98-1.98,3-3c1.61,20.56-14.36,38.36-26,54c-.42,.57-.84,1.14-1.27,1.73c-5.16,6.96-10.42,13.31-16.73,19.27c-2.41,2.36-4.78,4.75-7.08,7.22c-6.96,7.37-14.87,13.37-23.02,19.38c-1.54,1.13-3.06,2.28-4.58,3.43c-7.92,5.82-16.64,10.4-25.32,14.97c-.65,.34-1.29,.68-1.96,1.03c-21.43,11.12-52.67,20.74-76.73,13.47c-10.6-3.6-21.08-9.19-30.31-15.5c0-.66,0-1.32,0-2c-.66,0-1.32,0-2,0c0-.66,0-1.32,0-2c-.58-.25-1.15-.49-1.75-.75c-2.67-1.48-4.24-2.95-6.25-5.25c0-.66,0-1.32,0-2c-.66,0-1.32,0-2,0c-12.6-19.09-18.6-38.44-22-61c-.11-.68-.21-1.35-.32-2.05c-3.84-27-.37-60.14,11.32-84.95c.15-.32,.15-.32,.92-1.96C72.2,498.96,77.62,489.08,86,480c4.21,.24,7.72,.68,10.85,3.68c4.7,5.39,4.52,11.81,4.34,18.59c-.02,1.51-.04,3.02-.06,4.53c-.02,1.59-.05,3.17-.08,4.76c-.09,5.44-.12,10.89-.13,16.33c0,.54,0,1.07,0,1.62c-.02,17.87,1.85,35.34,7.08,52.49c.18,.61,.36,1.23,.54,1.86c3.96,13.61,10.14,26.14,18.01,37.91c1.32,2.02,2.42,4.05,3.45,6.23c.66,0,1.32,0,2,0c1.16,1.29,1.16,1.29,2.5,3.06c5.4,6.51,12.87,12.07,21.37,13.19c17.1,1.03,34.23-9.5,46.81-20.01c1.35-1.27,2.44-2.58,3.56-4.04c.58-.73,1.16-1.45,1.76-2.2c.66,0,1.32,0,2,0c.26-.57,.52-1.14,.78-1.73c1.33-2.48,2.89-4.38,4.72-6.52c22.83-27.83,33.39-64.02,30.04-99.75c-1.49-13.29-5.46-25.66-12.54-37c-.44-.72-.88-1.44-1.33-2.18C224.62,459.76,216.03,449.5,207,440c-.39-.42-.79-.83-1.2-1.26c-1.19-1.26-2.4-2.5-3.61-3.74c-.36-.37-.72-.75-1.1-1.13c-2.2-2.21-4.29-3.54-7.09-4.87c-3-3.43-3-3.43-3-6c-.66,0-1.32,0-2,0c-.98-.94-1.95-1.88-2.88-2.86c-1.86-1.9-3.93-3.53-5.99-5.2c-.47-.38-.93-.76-1.41-1.15c-2.79-2.26-5.61-4.49-8.45-6.68c-.62-.49-1.25-.97-1.9-1.47c-1.22-.95-2.45-1.9-3.69-2.83c-3.08-2.39-5.4-4.61-7.68-7.81c-2.19-.75-2.19-.75-4-1c0-.66,0-1.32,0-2c-.57-.25-1.13-.49-1.71-.75c-2.64-1.44-4.68-3.27-6.85-5.31c-3.68-3.39-7.44-6.66-11.31-9.81c-.46-.37-.91-.74-1.37-1.12c-2-1.62-3.98-3.17-6.08-4.64c-.55-.45-1.11-.91-1.68-1.37c0-.66,0-1.32,0-2c-.78-.31-1.57-.62-2.37-.94C119,365,119,365,117,364c0-.66,0-1.32,0-2c-.58-.25-1.17-.51-1.77-.77c-2.47-1.36-3.99-2.86-5.92-4.92c-2.8-2.92-5.68-5.44-8.93-7.87c-3.52-2.64-6.17-5.41-8.92-8.81c-2.01-2.24-4.32-3.78-6.8-5.46c-4.37-3.09-7.68-7.3-11.03-11.42c-1.33-1.43-2.55-2.5-4.08-3.67c-2.52-1.96-4.45-4.23-6.36-6.77c-2.56-3.3-5.19-6.47-8-9.56C42.29,288.34,30,272.53,23.71,254.06c-.8-2.32-1.65-4.61-2.51-6.9c-.59-1.68-1.18-3.36-1.76-5.03c-.29-.78-.58-1.55-.88-2.35c-1.78-5.37-1.42-8.52,.66-13.75c2.87-7.45,.5-16.73-1.15-24.25c-2.06-9.62-.47-18,1.56-27.47c.13-.64,.26-1.27,.4-1.93C26.78,140.53,38.12,112.69,57,86c.36-.51,.71-1.03,1.08-1.56C65.56,73.73,74.4,63.39,84.59,55.18c1.4-1.17,2.67-2.41,3.94-3.72C92.86,47.04,97.97,43.55,103,40c.5-.35,.99-.7,1.5-1.06c34.02-23.57,101.1-35.4,136.02-6.69ZM62,567c-4.81,29.26,3.22,63.02,20.46,87.23c1.76,2.33,3.63,4.56,5.54,6.77c.81,.97,1.61,1.94,2.42,2.91c.8,.93,1.59,1.85,2.39,2.78c.36,.42,.72,.84,1.1,1.28c2.19,2.44,3.81,3.6,7.09,4.03c-1.47-3.29-3.44-5.89-5.75-8.62c-19.66-24.09-29.55-56.13-30.11-86.85c-.06-3.32-.31-6.32-1.14-9.53c-.66,0-1.32,0-2,0Z" />
                    </g>
                  </svg>
                </span>
                <span
                  className="brand-wordmark"
                  style={{
                    fontSize: "13px",
                    letterSpacing: "0.18em",
                    color: "var(--mt-ink)",
                  }}
                >
                  MovieTelle
                </span>
              </div>
              <p
                className="footer-brand-copy"
                style={{
                  margin: "14px 0 0",
                  maxWidth: "280px",
                  fontSize: "13px",
                  lineHeight: 1.65,
                  color: "var(--mt-muted)",
                }}
              >
                Stays across Cebu &amp; Mactan, from booking to keyless arrival.
              </p>
              <div
                className="footer-brand-contact"
                aria-label="Cebu City Guest Desk"
              >
                <span className="footer-brand-clock">
                  Cebu City, PH · <span id="cebuLiveClock">{cebuClock}</span>
                </span>
                <div className="footer-brand-contact-links">
                  <a href="tel:+63324108821">+63 32 410 8821</a>
                  <a href="mailto:desk@movietelle.com">desk@movietelle.com</a>
                </div>
              </div>
            </div>

            <div className="fcol-stay">
              <p className="footer-col-kicker">Stay &amp; Arrival</p>
              <ul className="footer-nav-list">
                <li>
                  <Link href={publicHref("/properties")}>Properties</Link>
                </li>
                <li>
                  <Link href={publicHref("/search")}>Availability</Link>
                </li>
                <li>
                  <Link href="/check-in">Self check-in</Link>
                </li>
                <li>
                  <Link href="/check-out">Express check-out</Link>
                </li>
                <li>
                  <Link href="/#direct-faqs">Booking FAQs</Link>
                </li>
              </ul>
            </div>

            <div className="fcol-host">
              <p className="footer-col-kicker">Marketplace &amp; Hosts</p>
              <ul className="footer-nav-list">
                <li>
                  <Link href="/search">Stays</Link>
                </li>
                <li>
                  <Link href="/auth/sign-up">Become a host</Link>
                </li>
                <li>
                  <Link href="/auth/sign-in">Host sign in</Link>
                </li>
                <li>
                  <Link href={hostDeskHref("dashboard")}>Staff dashboard</Link>
                </li>
              </ul>
            </div>

            <div className="fcol-res">
              <p className="footer-col-kicker">Active Residences</p>
              <div className="residence-quick-list">
                <Link href="/properties" className="residence-quick-link">
                  <span>
                    <span className="residence-quick-title">Cebu IT Park</span>
                    <span className="residence-quick-sub">
                      Cinema Suites &amp; Express Studios
                    </span>
                  </span>
                  <span aria-hidden="true">↗</span>
                </Link>
                <Link href="/properties" className="residence-quick-link">
                  <span>
                    <span className="residence-quick-title">
                      Lapu-Lapu · Mactan
                    </span>
                    <span className="residence-quick-sub">
                      Bunk Lofts &amp; Airport Studios
                    </span>
                  </span>
                  <span aria-hidden="true">↗</span>
                </Link>
                <Link href="/properties" className="residence-quick-link">
                  <span>
                    <span className="residence-quick-title">Cebu City</span>
                    <span className="residence-quick-sub">
                      Signature Soaking Bath Suites
                    </span>
                  </span>
                  <span aria-hidden="true">↗</span>
                </Link>
              </div>
            </div>
          </div>
        </div>

        <div className="footer-wordmark-fullbleed" aria-hidden="true">
          <svg
            className="footer-wordmark-svg"
            viewBox="0 0 1200 124"
            preserveAspectRatio="xMidYMid meet"
            xmlns="http://www.w3.org/2000/svg"
          >
            <text
              x="6"
              y="106"
              textLength="1188"
              lengthAdjust="spacing"
              fontFamily="Montserrat, Inter, sans-serif"
              fontSize="112"
              fontWeight="700"
              fill="rgba(28, 23, 23, 0.13)"
            >
              MOVIETELLE
            </text>
          </svg>
        </div>

        <div className="footer-colophon-wrap">
          <div className="pub-container">
            <div className="footer-colophon">
              <span>
                © <FooterYear /> MovieTelle · Direct bookings in Cebu &amp;
                Mactan
              </span>
              <button
                id="backToTopBtn"
                type="button"
                className="back-top-btn"
                onClick={() => window.scrollTo({ top: 0, behavior: "smooth" })}
              >
                Back to top ↑
              </button>
            </div>
          </div>
        </div>
      </footer>
    </div>
  );
}
