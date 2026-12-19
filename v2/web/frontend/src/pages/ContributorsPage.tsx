import { useState } from "react";
import { UiIcon } from "../components/UiIcon";
import { EditorialPageHeader } from "../components/WestminsterBrand";

interface PersonProfile {
  id: string;
  name: string;
  initials: string;
  photoSrc: string;
  photoAlt: string;
  objectPosition?: string;
  isLogo?: boolean;
  linkedinUrl: string;
  projectRole?: string;
  externalAffiliation?: string;
}

const ACADEMIC_MENTOR: PersonProfile = {
  id: "mohamed-hemdan",
  name: "Mohamed Hemdan",
  initials: "MH",
  photoSrc: "/images/contributors/mohamed-hemdan.webp",
  photoAlt: "Portrait of Mohamed Hemdan, Teaching Assistant and Project Mentor",
  objectPosition: "50% 45%",
  linkedinUrl: "https://www.linkedin.com/in/mohamed-hemdan-64b255241",
  projectRole: "Teaching Assistant & Project Mentor",
  externalAffiliation: "AI Engineer at Blitz Armada"
};

const PROJECT_LEADER: PersonProfile = {
  id: "ahmed-mohamed-refaat",
  name: "Ahmed Mohamed Refaat",
  initials: "AR",
  photoSrc: "/images/contributors/ahmed-mohamed-refaat.webp",
  photoAlt: "Portrait of Ahmed Mohamed Refaat, Team Leader",
  objectPosition: "50% 46%",
  linkedinUrl: "https://www.linkedin.com/in/ahmed-mohamed-refaat-642064330",
  projectRole: "Team Leader"
};

const PROJECT_CONTRIBUTORS: PersonProfile[] = [
  {
    id: "joyce-george",
    name: "Joyce George",
    initials: "JG",
    photoSrc: "/images/contributors/joyce-george.webp",
    photoAlt: "Portrait of Joyce George",
    objectPosition: "50% 42%",
    linkedinUrl: "https://www.linkedin.com/in/joyce-george"
  },
  {
    id: "bishoy-ashraf",
    name: "Bishoy Ashraf",
    initials: "BA",
    photoSrc: "/images/contributors/bishoy-ashraf.webp",
    photoAlt: "Portrait of Bishoy Ashraf",
    objectPosition: "50% 35%",
    linkedinUrl: "https://www.linkedin.com/in/bishoy-ashraf-8aa0b6382"
  },
  {
    id: "noura-maher-elamin",
    name: "Noura Maher Elamin",
    initials: "NE",
    photoSrc: "/images/contributors/noura-maher-elamin.webp",
    photoAlt: "Profile logo of Noura Maher Elamin",
    objectPosition: "50% 50%",
    isLogo: true,
    linkedinUrl: "https://www.linkedin.com/in/nouramaherelamin"
  },
  {
    id: "youssef-wael-mahmoud",
    name: "Youssef Wael Mahmoud",
    initials: "YM",
    photoSrc: "/images/contributors/youssef-wael-mahmoud.webp",
    photoAlt: "Portrait of Youssef Wael Mahmoud",
    objectPosition: "50% 38%",
    linkedinUrl: "https://www.linkedin.com/in/youssef-wael-mahmoud-8b7572330"
  }
];

function LinkedInIcon() {
  return (
    <svg
      width="16"
      height="16"
      viewBox="0 0 24 24"
      fill="currentColor"
      aria-hidden="true"
      focusable="false"
      style={{ flexShrink: 0 }}
    >
      <path d="M19 3a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h14m-.5 15.5v-5.3a3.26 3.26 0 0 0-3.26-3.26c-.85 0-1.84.52-2.28 1.3v-1.11h-2.79v8.37h2.79v-4.93c0-.77.62-1.4 1.39-1.4a1.4 1.4 0 0 1 1.4 1.4v4.93h2.75M6.88 8.56a1.68 1.68 0 0 0 1.68-1.68c0-.93-.75-1.69-1.68-1.69a1.69 1.69 0 0 0-1.69 1.69c0 .93.76 1.68 1.69 1.68m1.39 9.94v-8.37H5.5v8.37h2.77z" />
    </svg>
  );
}

function ProfileCard({ person, featured = false }: { person: PersonProfile; featured?: boolean }) {
  const [imgFailed, setImgFailed] = useState(false);

  return (
    <article className={featured ? "contributor-card contributor-card-featured" : "contributor-card"}>
      <div
        className={person.isLogo ? "contributor-avatar contributor-avatar-logo" : "contributor-avatar"}
        aria-hidden={imgFailed ? undefined : undefined}
      >
        {!imgFailed ? (
          <img
            src={person.photoSrc}
            alt={person.photoAlt}
            width={120}
            height={120}
            loading="eager"
            decoding="async"
            className="contributor-avatar-img"
            style={{ objectPosition: person.objectPosition ?? "50% 50%" }}
            onError={() => setImgFailed(true)}
          />
        ) : (
          <span className="contributor-avatar-fallback" role="img" aria-label={person.photoAlt}>
            {person.initials}
          </span>
        )}
      </div>

      <div className="contributor-info-col">
        <div className="contributor-body">
          <h3 className="contributor-name">{person.name}</h3>
          {person.projectRole && <p className="contributor-role">{person.projectRole}</p>}
          {person.externalAffiliation && (
            <p className="contributor-affiliation">{person.externalAffiliation}</p>
          )}
        </div>

        <div className="contributor-actions">
          <a
            href={person.linkedinUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="contributor-linkedin-link"
            aria-label={`LinkedIn profile of ${person.name} (opens in new tab)`}
          >
            <LinkedInIcon />
            <span>LinkedIn</span>
          </a>
        </div>
      </div>
    </article>
  );
}

export function ContributorsPage() {
  return (
    <div>
      <EditorialPageHeader
        compact
        heroVariant="contributors"
        eyebrow="Mentorship, Leadership & Team"
        title="Contributors"
        subtitle="The People Behind Hindcast London"
      />

      <div className="contributors-top-grid">
        <section className="hl-section contributors-section" aria-labelledby="section-mentorship">
          <div className="section-heading-row" style={{ marginBottom: "0.75rem" }}>
            <UiIcon name="medal" size={20} />
            <h2 id="section-mentorship" className="contributors-section-title" style={{ margin: 0 }}>
              Academic Mentorship
            </h2>
          </div>
          <div className="contributors-single-grid">
            <ProfileCard person={ACADEMIC_MENTOR} featured />
          </div>
        </section>

        <section className="hl-section contributors-section" aria-labelledby="section-leadership">
          <div className="section-heading-row" style={{ marginBottom: "0.75rem" }}>
            <UiIcon name="star" size={20} />
            <h2 id="section-leadership" className="contributors-section-title" style={{ margin: 0 }}>
              Project Leadership
            </h2>
          </div>
          <div className="contributors-single-grid">
            <ProfileCard person={PROJECT_LEADER} featured />
          </div>
        </section>
      </div>

      <section className="hl-section contributors-section" aria-labelledby="section-contributors">
        <div className="section-heading-row" style={{ marginBottom: "0.85rem" }}>
          <UiIcon name="users" size={20} />
          <h2 id="section-contributors" className="contributors-section-title" style={{ margin: 0 }}>
            Project Contributors
          </h2>
        </div>
        <div className="contributors-team-grid">
          {PROJECT_CONTRIBUTORS.map((person) => (
            <ProfileCard key={person.id} person={person} />
          ))}
        </div>
      </section>
    </div>
  );
}
