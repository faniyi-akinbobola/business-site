import Link from "next/link";
import type { Service } from "@/data/catalogue";
import { formatNaira, priceBooking } from "@/features/booking/pricing";
import Money from "@/components/Money";
import { SAMPLE_LABEL, isSampleImage } from "@/data/sample-images";

export const durationLabel = (mins: number) =>
  mins >= 60 ? `${Math.floor(mins / 60)}h${mins % 60 ? ` ${mins % 60}m` : ""}` : `${mins} min`;

export default function ServiceCard({ service }: { service: Service }) {
  const { depositDueKobo } = priceBooking([{
    priceKobo: service.priceKobo, durationMinutes: service.durationMinutes,
    depositType: service.depositType, depositValue: service.depositValue, addOns: [],
  }]);
  return (
    <article className="service-card">
      {service.imageUrl ? (
        <span className="service-card-media">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img className="service-card-img" src={service.imageUrl}
            alt={isSampleImage(service.imageUrl) ? `Sample image for ${service.name}` : `${service.name} by Tiffe`}
            loading="lazy" />
          {isSampleImage(service.imageUrl) ? <span className="sample-chip">{SAMPLE_LABEL}</span> : null}
        </span>
      ) : (
        <div className="service-card-img is-placeholder" role="img"
          aria-label={`Photo of ${service.name} by Tiffe coming soon`}>
          Photo of Tiffe&apos;s work coming soon
        </div>
      )}
      <div>
        <h3>{service.name}</h3>
        <span className="tagline">{service.tagline}</span>
      </div>
      <p>{service.description}</p>
      <ul>{service.includes.map((i) => <li key={i}>{i}</li>)}</ul>
      {service.addOns.length > 0 && (
        <p className="muted">Add-ons: {service.addOns.map((a) => `${a.name} (+${formatNaira(a.priceKobo)})`).join(" · ")}</p>
      )}
      {service.preparationInstructions && (
        <p className="service-prep"><strong>Before your appointment:</strong> {service.preparationInstructions}</p>
      )}
      <div className="service-meta">
        <span className="price"><Money kobo={service.priceKobo} /></span>
        <span className="service-meta-details">
          <span>{durationLabel(service.durationMinutes)}</span>
          <span className="meta-dot" aria-hidden="true" />
          <span>Deposit <Money kobo={depositDueKobo} className="meta-deposit" /></span>
        </span>
      </div>
      <Link className="btn btn-dark" href={`/book?service=${service.slug}`} aria-label={`Book ${service.name}`}>
        Book {service.name}
      </Link>
    </article>
  );
}
