type Subject = { subjectId: string; subjectCode: string; subjectNameEn: string | null };

function normalize(value: string) {
  return value.normalize("NFD").replace(/\p{M}/gu, "").replace(/[đĐ]/g, "d").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
}

/** Only select a unique code or name match; unknown and ambiguous files stay unclassified. */
export function matchMaterialSubject(fileName: string, subjects: Subject[]): string | undefined {
  const text = ` ${normalize(fileName.replace(/\.[^.]+$/, ""))} `;
  const codes = subjects.filter((subject) => text.includes(` ${normalize(subject.subjectCode)} `));
  if (codes.length) return codes.length === 1 ? codes[0].subjectId : undefined;
  const matches = subjects.filter((subject) => {
    const name = normalize(subject.subjectNameEn ?? "");
    return name.length >= 5 && (text.includes(` ${name} `) ||
      (name.includes("ho chi minh") && text.includes(" ho chi minh ")));
  });
  return matches.length === 1 ? matches[0].subjectId : undefined;
}
