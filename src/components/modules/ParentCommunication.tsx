import { useState } from "react";
import { Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { AlertTriangle, FileText, Megaphone, Phone, Mail, Pin, Search, Users } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Pager } from "@/components/portal/Paged";
import { useSchoolClasses } from "@/hooks/useSchoolClasses";
import { getParentCommunicationHub } from "@/lib/parent-communication.functions";

const ALL_CLASSES = "__all";
const day = (iso: string) => (iso ? new Date(iso).toLocaleDateString(undefined, { dateStyle: "medium" }) : "");

/**
 * Parent Communication hub. Owns no records: guardian contacts come from
 * Students, announcements from Messaging and circulars from Publicity, all
 * checked against the guardian rules in People Configuration.
 */
export function ParentCommunication() {
  const load = useServerFn(getParentCommunicationHub);
  const { names: classNames } = useSchoolClasses();
  const [search, setSearch] = useState("");
  const [className, setClassName] = useState("");
  const [page, setPage] = useState(1);

  const { data, isLoading, error } = useQuery({
    queryKey: ["parentCommunicationHub", search, className, page],
    queryFn: () => load({ data: { search, className, page } }),
    placeholderData: (prev) => prev,
  });

  if (error) {
    return (
      <div className="surface p-6 text-sm text-destructive">
        {error instanceof Error ? error.message : "Could not load Parent Communication."}
      </div>
    );
  }
  if (!data) {
    return <div className="surface p-6 text-sm text-muted-foreground">Loading parent communication…</div>;
  }

  const { rules, contacts, announcements, circulars, canManage } = data;
  const withGaps = contacts.filter((c) => c.gaps.length > 0).length;

  return (
    <div className="space-y-6">
      <div className="grid gap-4 sm:grid-cols-3">
        <Stat icon={<Users className="size-5" />} label={canManage ? "Students with guardians" : "My children"} value={data.totalContacts} />
        <Stat icon={<Megaphone className="size-5" />} label="Current announcements" value={announcements.length} />
        <Stat icon={<FileText className="size-5" />} label="Published circulars" value={circulars.length} />
      </div>

      <Tabs defaultValue="contacts">
        <TabsList>
          <TabsTrigger value="contacts">Guardian contacts</TabsTrigger>
          <TabsTrigger value="announcements">Announcements</TabsTrigger>
          <TabsTrigger value="circulars">Circulars</TabsTrigger>
        </TabsList>

        <TabsContent value="contacts" className="space-y-4">
          <div className="surface space-y-3 p-4">
            <p className="text-xs text-muted-foreground">
              From Students. Rules from People Configuration:{" "}
              {rules.primaryRequired ? "a primary contact is required" : "a primary contact is optional"}
              {typeof rules.maxGuardians === "number" ? `, up to ${rules.maxGuardians} guardians per student` : ""}.
            </p>
            {canManage && (
              <div className="grid gap-2 sm:grid-cols-[minmax(0,1fr)_14rem]">
                <div className="relative">
                  <Search className="absolute left-2.5 top-2.5 size-4 text-muted-foreground" aria-hidden />
                  <Input
                    aria-label="Search student or guardian"
                    className="pl-8"
                    placeholder="Search student or guardian"
                    value={search}
                    onChange={(e) => {
                      setSearch(e.target.value);
                      setPage(1);
                    }}
                  />
                </div>
                <Select
                  value={className || ALL_CLASSES}
                  onValueChange={(v) => {
                    setClassName(v === ALL_CLASSES ? "" : v);
                    setPage(1);
                  }}
                >
                  <SelectTrigger aria-label="Class">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value={ALL_CLASSES}>All classes</SelectItem>
                    {classNames.map((c) => (
                      <SelectItem key={c} value={c}>
                        {c}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            )}
            {canManage && withGaps > 0 && (
              <p className="flex items-center gap-2 text-xs text-warning">
                <AlertTriangle className="size-4 shrink-0" aria-hidden />
                {withGaps} on this page need attention — fix them in Students.
              </p>
            )}
          </div>

          {contacts.length === 0 ? (
            <div className="surface p-6 text-sm text-muted-foreground">
              {isLoading ? "Loading…" : "No guardian contacts found."}
            </div>
          ) : (
            <ul className="space-y-2">
              {contacts.map((c) => (
                <li key={c.id} className="surface grid gap-3 p-4 sm:grid-cols-2">
                  <div className="min-w-0">
                    <p className="truncate font-semibold">{c.studentName}</p>
                    <p className="text-xs text-muted-foreground">
                      {[c.className, c.admissionNumber].filter(Boolean).join(" · ")}
                    </p>
                    {c.gaps.map((g) => (
                      <Badge key={g} variant="outline" className="mr-1 mt-2 border-warning/40 text-warning">
                        {g}
                      </Badge>
                    ))}
                  </div>
                  <div className="min-w-0 space-y-1 text-sm">
                    <p className="truncate">
                      {c.guardianName || "—"}
                      {c.relationship ? <span className="text-muted-foreground"> · {c.relationship}</span> : null}
                    </p>
                    {c.guardianPhone && (
                      <a href={`tel:${c.guardianPhone}`} className="flex items-center gap-1.5 text-primary">
                        <Phone className="size-3.5 shrink-0" aria-hidden /> <span className="truncate">{c.guardianPhone}</span>
                      </a>
                    )}
                    {c.guardianEmail && (
                      <a href={`mailto:${c.guardianEmail}`} className="flex items-center gap-1.5 text-primary">
                        <Mail className="size-3.5 shrink-0" aria-hidden /> <span className="truncate">{c.guardianEmail}</span>
                      </a>
                    )}
                    {c.emergencyName && (
                      <p className="truncate text-xs text-muted-foreground">
                        Emergency: {c.emergencyName}
                        {c.emergencyRelationship ? ` (${c.emergencyRelationship})` : ""}
                        {c.emergencyPhone ? ` · ${c.emergencyPhone}` : ""}
                      </p>
                    )}
                  </div>
                </li>
              ))}
            </ul>
          )}
          <Pager
            page={data.page - 1}
            pages={Math.max(1, Math.ceil(data.totalContacts / data.pageSize))}
            total={data.totalContacts}
            pageSize={data.pageSize}
            setPage={(n) => setPage(n + 1)}
          />
        </TabsContent>

        <TabsContent value="announcements" className="space-y-3">
          <SourceNote
            text={`From Messaging, for: ${data.audiences.join(", ") || "no configured audience"}.`}
            moduleId="messaging"
            label="Open Messaging"
            show={canManage}
          />
          {announcements.length === 0 ? (
            <div className="surface p-6 text-sm text-muted-foreground">No current announcements for parents.</div>
          ) : (
            announcements.map((a) => (
              <article key={a.id} className="surface space-y-1 p-4">
                <div className="flex flex-wrap items-center gap-2">
                  {a.pinned && <Pin className="size-4 text-primary" aria-label="Pinned" />}
                  <h3 className="min-w-0 font-semibold">{a.title}</h3>
                  <Badge variant="secondary">{a.audience}</Badge>
                  <Badge variant="outline" className="capitalize">{a.priority}</Badge>
                </div>
                {a.summary && <p className="text-sm text-muted-foreground">{a.summary}</p>}
                <p className="text-xs text-muted-foreground">
                  {day(a.publishAt)}
                  {a.channels.length ? ` · ${a.channels.join(", ")}` : ""}
                </p>
              </article>
            ))
          )}
        </TabsContent>

        <TabsContent value="circulars" className="space-y-3">
          <SourceNote text="From Publicity." moduleId="publicity" label="Open Publicity" show={canManage} />
          {circulars.length === 0 ? (
            <div className="surface p-6 text-sm text-muted-foreground">No published circulars.</div>
          ) : (
            circulars.map((c) => (
              <article key={c.id} className="surface space-y-1 p-4">
                <h3 className="font-semibold">{c.title}</h3>
                <p className="text-xs text-muted-foreground">
                  {[c.reference, c.department, day(c.issueDate)].filter(Boolean).join(" · ")}
                </p>
                {c.summary && <p className="text-sm text-muted-foreground">{c.summary}</p>}
                {c.documentUrl && (
                  <a href={c.documentUrl} target="_blank" rel="noreferrer" className="text-sm text-primary underline">
                    {c.documentName || "Open document"}
                  </a>
                )}
              </article>
            ))
          )}
        </TabsContent>
      </Tabs>
    </div>
  );
}

function Stat({ icon, label, value }: { icon: React.ReactNode; label: string; value: number }) {
  return (
    <div className="surface flex items-center gap-3 p-4">
      <span className="flex size-10 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary">{icon}</span>
      <div className="min-w-0">
        <p className="text-2xl font-bold">{value}</p>
        <p className="truncate text-xs text-muted-foreground">{label}</p>
      </div>
    </div>
  );
}

function SourceNote({ text, moduleId, label, show }: { text: string; moduleId: string; label: string; show: boolean }) {
  return (
    <p className="text-xs text-muted-foreground">
      {text}{" "}
      {show && (
        <Link to="/portal/$moduleId" params={{ moduleId }} className="text-primary underline">
          {label}
        </Link>
      )}
    </p>
  );
}
