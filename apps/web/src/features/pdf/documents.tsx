import { Document, Link, Page, Text, View } from "@react-pdf/renderer";
import {
  SECTION_TITLES,
  SIDE_SECTIONS,
  visibleSections,
  type CoverLetter,
  type Layout,
  type Resume,
  type SectionId,
} from "@resume-forge/core";
import { Fragment, type ReactNode } from "react";
import { SocialIcon } from "./SocialIcon.tsx";
import { compactWidth, contactOverflows, contactParts } from "./social.ts";
import { contactItems, toHref } from "./text.ts";
import { themeFor, type Theme } from "./theme.ts";

const filled = (items: readonly string[]): string[] => items.map((s) => s.trim()).filter(Boolean);

function pageStyle(t: Theme, padX = t.padX) {
  return {
    fontFamily: t.regular,
    fontSize: t.body,
    lineHeight: t.leading,
    color: "#111111",
    paddingHorizontal: padX,
    paddingVertical: t.padY,
  };
}

function CompactContact({ t, resume, width }: { t: Theme; resume: Resume; width: number }) {
  const parts = contactParts(resume.basics);
  // Everything on one line when it fits; otherwise details on one row and socials on the next.
  const oneRow = compactWidth(parts, t.body) <= width;
  const row = {
    flexDirection: "row",
    flexWrap: "wrap",
    justifyContent: t.nameAlign === "center" ? "center" : "flex-start",
    alignItems: "center",
    columnGap: 12,
  } as const;
  const linkStyle = { color: t.muted, textDecoration: "none" } as const;
  const plain = parts.plain.map((c, i) =>
    c.href ? (
      <Link key={`p${i}`} src={c.href} style={linkStyle}>
        {c.text}
      </Link>
    ) : (
      <Text key={`p${i}`} style={{ color: t.muted }}>
        {c.text}
      </Text>
    ),
  );
  const socials = parts.socials.map((c, i) => (
    <Link key={`s${i}`} src={c.href} style={linkStyle}>
      <View style={{ flexDirection: "row", alignItems: "center", columnGap: 3 }}>
        <SocialIcon kind={c.kind} size={t.body + 1} color={t.muted} />
        <Text style={{ color: t.muted }}>{c.label}</Text>
      </View>
    </Link>
  ));
  if (oneRow) {
    return (
      <View style={{ marginTop: 3 }}>
        <View style={row}>
          {plain}
          {socials}
        </View>
      </View>
    );
  }
  return (
    <View style={{ marginTop: 3, rowGap: 3 }}>
      {plain.length > 0 && <View style={row}>{plain}</View>}
      {socials.length > 0 && <View style={row}>{socials}</View>}
    </View>
  );
}

function Header({ t, resume, width }: { t: Theme; resume: Resume; width: number }) {
  const items = contactItems(resume.basics);
  // One line if it fits; otherwise links become an icon and a username (the full URL stays clickable).
  const compact = contactOverflows(
    items.map((c) => c.text),
    t.body,
    t.contactSeparator,
    width,
  );
  const align = t.nameAlign;
  return (
    <View
      style={{
        marginBottom: 4 * t.space,
        alignItems: align === "center" ? "center" : "flex-start",
      }}
    >
      {resume.basics.name.trim() && (
        <Text
          style={{
            fontFamily: t.bold,
            fontSize: t.nameSize,
            lineHeight: 1.15,
            color: t.nameColor,
            textAlign: align,
          }}
        >
          {resume.basics.name.trim()}
        </Text>
      )}
      {items.length > 0 && compact && <CompactContact t={t} resume={resume} width={width} />}
      {items.length > 0 && !compact && (
        <Text style={{ marginTop: 3, textAlign: align, color: t.muted }}>
          {items.map((c, i) => (
            <Fragment key={`${i}-${c.text}`}>
              {i > 0 ? t.contactSeparator : ""}
              {c.href ? (
                <Link src={c.href} style={{ color: t.muted, textDecoration: "none" }}>
                  {c.text}
                </Link>
              ) : (
                c.text
              )}
            </Fragment>
          ))}
        </Text>
      )}
    </View>
  );
}

function Heading({ t, title }: { t: Theme; title: string }) {
  return (
    <View
      minPresenceAhead={40}
      style={{
        marginTop: 9 * t.space,
        marginBottom: 4 * t.space,
        paddingBottom: 1.5,
        borderBottomWidth: t.headingRule ? 0.75 : 0,
        borderBottomColor: t.headingRule ?? "#000000",
      }}
    >
      <Text
        style={{
          fontFamily: t.bold,
          fontSize: t.headingSize,
          color: t.headingColor,
          textTransform: t.headingUpper ? "uppercase" : "none",
          letterSpacing: t.headingTracking,
        }}
      >
        {title}
      </Text>
    </View>
  );
}

function Row({ t, left, right }: { t: Theme; left: ReactNode; right?: ReactNode }) {
  return (
    <View style={{ flexDirection: "row", justifyContent: "space-between" }}>
      <Text style={{ flexShrink: 1, paddingRight: 8 }}>{left}</Text>
      {right ? <Text style={{ color: t.muted }}>{right}</Text> : null}
    </View>
  );
}

function Bullets({ t, items }: { t: Theme; items: readonly string[] }) {
  const list = filled(items);
  if (list.length === 0) return null;
  return (
    <View style={{ marginTop: 2 * t.space }}>
      {list.map((b, i) => (
        <View
          key={`${i}-${b.slice(0, 12)}`}
          wrap={false}
          style={{ flexDirection: "row", marginBottom: 1.2 * t.space }}
        >
          <Text style={{ width: 12, paddingLeft: 3 }}>{"\u2022"}</Text>
          <Text style={{ flex: 1 }}>{b}</Text>
        </View>
      ))}
    </View>
  );
}

function Bold({ t, children }: { t: Theme; children: ReactNode }) {
  return <Text style={{ fontFamily: t.bold }}>{children}</Text>;
}
function Ital({ t, children }: { t: Theme; children: ReactNode }) {
  return <Text style={{ fontFamily: t.italic }}>{children}</Text>;
}

function SectionBody({
  t,
  id,
  resume,
  side,
}: {
  t: Theme;
  id: SectionId;
  resume: Resume;
  side: boolean;
}) {
  switch (id) {
    case "summary":
      return <Text>{resume.summary.trim()}</Text>;
    case "skills":
      return (
        <View>
          {resume.skills
            .filter((s) => filled(s.items).length > 0)
            .map((s, i) => (
              <Text key={`${i}-${s.category}`} style={{ marginBottom: (side ? 4 : 1) * t.space }}>
                {s.category.trim() && (
                  <Bold t={t}>
                    {s.category.trim()}
                    {side ? "\n" : ": "}
                  </Bold>
                )}
                {filled(s.items).join(", ")}
              </Text>
            ))}
        </View>
      );
    case "experience":
      return (
        <View>
          {resume.experience.map((e, i) => {
            const first = t.orgFirst ? e.company : e.role;
            const second = t.orgFirst ? e.role : e.company;
            return (
              <View
                key={`${i}-${e.company}-${e.role}`}
                style={{ marginTop: i === 0 ? 0 : 5 * t.space }}
              >
                <View minPresenceAhead={30}>
                  <Row t={t} left={<Bold t={t}>{first}</Bold>} right={e.dates} />
                </View>
                {(second.trim() || e.location.trim()) && (
                  <Row
                    t={t}
                    left={<Ital t={t}>{second}</Ital>}
                    right={e.location.trim() ? <Ital t={t}>{e.location}</Ital> : undefined}
                  />
                )}
                <Bullets t={t} items={e.bullets} />
              </View>
            );
          })}
        </View>
      );
    case "projects":
      return (
        <View>
          {resume.projects.map((p, i) => (
            <View key={`${i}-${p.name}`} style={{ marginTop: i === 0 ? 0 : 5 * t.space }}>
              <View minPresenceAhead={30}>
                <Row
                  t={t}
                  left={
                    <>
                      <Bold t={t}>{p.name}</Bold>
                      {p.tech.trim() && <Ital t={t}>{` | ${p.tech.trim()}`}</Ital>}
                    </>
                  }
                  right={p.dates}
                />
              </View>
              {p.link.trim() && (
                <Link src={toHref(p.link.trim())}>
                  <Text style={{ color: t.muted }}>{p.link.trim()}</Text>
                </Link>
              )}
              <Bullets t={t} items={p.bullets} />
            </View>
          ))}
        </View>
      );
    case "education":
      return (
        <View>
          {resume.education.map((e, i) =>
            side ? (
              <View
                key={`${i}-${e.school}`}
                style={{ marginTop: i === 0 ? 0 : 5 * t.space }}
                wrap={false}
              >
                <Text style={{ fontFamily: t.bold }}>{e.school}</Text>
                {e.degree.trim() && <Text>{e.degree}</Text>}
                {(e.dates.trim() || e.location.trim()) && (
                  <Text style={{ color: t.muted }}>
                    {[e.dates, e.location]
                      .map((s) => s.trim())
                      .filter(Boolean)
                      .join(" \u00b7 ")}
                  </Text>
                )}
                {e.details.trim() && <Text>{e.details}</Text>}
              </View>
            ) : (
              <View
                key={`${i}-${e.school}`}
                style={{ marginTop: i === 0 ? 0 : 4 * t.space }}
                wrap={false}
              >
                <Row t={t} left={<Bold t={t}>{e.school}</Bold>} right={e.dates} />
                {(e.degree.trim() || e.location.trim()) && (
                  <Row
                    t={t}
                    left={<Ital t={t}>{e.degree}</Ital>}
                    right={e.location.trim() ? <Ital t={t}>{e.location}</Ital> : undefined}
                  />
                )}
                {e.details.trim() && <Text>{e.details}</Text>}
              </View>
            ),
          )}
        </View>
      );
    case "certifications":
      return <Bullets t={t} items={resume.certifications} />;
  }
}

function Section({
  t,
  id,
  resume,
  side = false,
}: {
  t: Theme;
  id: SectionId;
  resume: Resume;
  side?: boolean;
}) {
  return (
    <View>
      <Heading t={t} title={id === "skills" && !side ? "Technical Skills" : SECTION_TITLES[id]} />
      <SectionBody t={t} id={id} resume={resume} side={side} />
    </View>
  );
}

export function ResumeDocument({
  resume,
  layout,
  scale = 1,
}: {
  resume: Resume;
  layout: Layout;
  scale?: number;
}) {
  const t = themeFor(layout, scale);
  const ids = visibleSections(resume, layout);
  const name = resume.basics.name.trim() || "Resume";
  const sideIds = t.columns === 2 ? ids.filter((id) => SIDE_SECTIONS.includes(id)) : [];
  const mainIds = ids.filter((id) => !sideIds.includes(id));
  return (
    <Document
      title={`${name} - Resume`}
      author={name}
      creator="Resume Forge"
      producer="Resume Forge"
    >
      <Page size="LETTER" style={pageStyle(t)}>
        <Header t={t} resume={resume} width={612 - 2 * t.padX} />
        {t.columns === 2 && sideIds.length > 0 ? (
          <View style={{ flexDirection: "row", gap: 18 }}>
            <View style={{ width: "31%" }}>
              {sideIds.map((id) => (
                <Section key={id} t={t} id={id} resume={resume} side />
              ))}
            </View>
            <View style={{ flex: 1 }}>
              {mainIds.map((id) => (
                <Section key={id} t={t} id={id} resume={resume} />
              ))}
            </View>
          </View>
        ) : (
          ids.map((id) => <Section key={id} t={t} id={id} resume={resume} />)
        )}
      </Page>
    </Document>
  );
}

export function CoverLetterDocument({
  resume,
  letter,
  layout,
}: {
  resume: Resume;
  letter: CoverLetter;
  layout: Layout;
}) {
  const t = themeFor(layout);
  const name = resume.basics.name.trim();
  const recipient = [letter.recipient.name, letter.recipient.title, letter.recipient.company]
    .map((s) => s.trim())
    .filter(Boolean);
  const gap = { marginTop: 9 };
  return (
    <Document
      title={`${name || "Cover letter"} - Cover Letter`}
      author={name}
      creator="Resume Forge"
      producer="Resume Forge"
    >
      <Page size="LETTER" style={{ ...pageStyle(t, 64), fontSize: t.body + 1, lineHeight: 1.4 }}>
        <Header t={t} resume={resume} width={612 - 2 * 64} />
        {letter.date.trim() && <Text style={{ marginTop: 18 }}>{letter.date.trim()}</Text>}
        {recipient.length > 0 && (
          <View style={{ marginTop: 10 }}>
            {recipient.map((l, i) => (
              <Text key={`${i}-${l}`}>{l}</Text>
            ))}
          </View>
        )}
        <Text style={{ marginTop: 14 }}>{letter.salutation}</Text>
        {filled(letter.paragraphs).map((p, i) => (
          <Text key={`${i}-${p.slice(0, 12)}`} style={gap}>
            {p}
          </Text>
        ))}
        <Text style={{ marginTop: 14 }}>{letter.closing}</Text>
        <Text style={{ marginTop: 20 }}>{name}</Text>
      </Page>
    </Document>
  );
}
