'use client';

import { Fragment, useState } from 'react';
import {
  AlertTriangle, CalendarCheck, ClipboardCheck, Hammer, Sparkles, CalendarRange, CheckCircle2, ChevronRight, Circle, CircleHelp, Clock, Gauge, ListChecks, Package, PackageOpen, PackageX,
  Search, ShieldCheck, Truck, Users, Wallet, Warehouse, Wrench, XCircle, type LucideIcon,
} from 'lucide-react';
import { cn } from '@/lib/utils';
import { Explain, FLAG, FlagPills, Pill, RUN_STATUS, RunStatusPill, Section, Stat, fmt, money } from './shared';
import { keyActivate } from '@/lib/a11y';

const VIEWS = [
  ['risks', 'Risks & actions'], ['manpower', 'Manpower & labour'], ['materials', 'Materials & stock'], ['space', 'Warehouse & capacity'],
  ['cost', 'Cost estimate'], ['timeline', 'Timeline & formulas'], ['assumptions', 'Assumptions & data'],
] as const;

/**
 * Results dashboard: project card + KPIs + workflow on top, detail tabs below.
 * Every number comes from the stored run; nothing is recalculated here.
 */
export function ResultsView({ run, aside }: { run: any; aside?: React.ReactNode }) {
  const [view, setView] = useState<string>('risks');
  const r = run.result;
  const cur = r.summary.currency;
  const failed = r.overallStatus === 'INSUFFICIENT_DATA' && !r.stages.length;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <RunStatusPill status={r.overallStatus} />
        <span className="text-xs text-muted-foreground">Run #{run.runNumber} · {run.scenarioName} · data as of {r.asOf} · {r.engineVersion}</span>
        {run.stale && <Pill className="bg-warning-subtle text-warning-foreground border-warning-border">Inputs changed since this run — calculate again</Pill>}
        <FlagPills flags={r.flags} />
      </div>

      <div className="grid gap-4 xl:grid-cols-[300px_minmax(0,1fr)] items-start">
        {aside}
        <div className="space-y-4 min-w-0">
          {failed ? (
            <Section title="The plan could not be calculated" hint="Complete these inputs and calculate again. Nothing was estimated in their place.">
              <ul className="space-y-1.5">
                {r.errors.map((e: any, i: number) => (
                  <li key={i} className="flex gap-2 text-sm text-foreground-secondary"><XCircle className="h-4 w-4 text-danger-foreground mt-0.5 shrink-0" />{e.message}</li>
                ))}
              </ul>
            </Section>
          ) : (
            <>
              <KpiTiles r={r} cur={cur} />
              <WorkflowStrip r={r} />
            </>
          )}
        </div>
      </div>

      {!failed && (
        <>
          <div className="flex gap-1 border-b border-border overflow-x-auto">
            {VIEWS.map(([k, label]) => (
              <button key={k} onClick={() => setView(k)} className={cn('px-3 py-2 text-sm -mb-px border-b-2 whitespace-nowrap', view === k ? 'border-primary text-primary font-medium' : 'border-transparent text-muted-foreground hover:text-foreground')}>{label}</button>
            ))}
          </div>
          {r.overallStatus === 'READY_FOR_PLANNING_REVIEW' && <p className="text-xs text-muted-foreground">Ready for planning review — this is not an approval or a release for execution.</p>}
          {view === 'risks' && <RisksView r={r} />}
          {view === 'manpower' && <ManpowerView r={r} cur={cur} />}
          {view === 'materials' && <MaterialsView r={r} cur={cur} />}
          {view === 'space' && <SpaceView r={r} />}
          {view === 'cost' && <CostView r={r} />}
          {view === 'timeline' && <WorkflowView r={r} />}
          {view === 'assumptions' && <AssumptionsView run={run} />}
        </>
      )}
    </div>
  );
}

type Tone = 'neutral' | 'good' | 'warn' | 'bad';
const TONE: Record<Tone, string> = { neutral: 'text-foreground', good: 'text-primary', warn: 'text-warning-foreground', bad: 'text-danger-foreground' };

function Kpi({ icon: Icon, label, value, sub, tone = 'neutral' }: { icon: LucideIcon; label: string; value: React.ReactNode; sub?: React.ReactNode; tone?: Tone }) {
  return (
    <div className="bg-card rounded-xl border border-border shadow-sm p-4 flex gap-3 min-w-0">
      <span className="h-9 w-9 rounded-lg bg-accent text-primary grid place-items-center shrink-0"><Icon className="h-[18px] w-[18px]" /></span>
      <div className="min-w-0">
        <p className="text-xs text-muted-foreground">{label}</p>
        <p className={cn('text-lg font-semibold leading-tight mt-0.5', TONE[tone])}>{value}</p>
        {sub && <p className="text-[11px] text-muted-foreground mt-1 leading-snug">{sub}</p>}
      </div>
    </div>
  );
}

function KpiTiles({ r, cur }: { r: any; cur: string }) {
  const s = r.summary;
  const mp = r.manpower;
  const late = (s.scheduleVarianceWorkingDays ?? 0) > 0;
  const short = r.materials.filter((m: any) => m.shortage > 0 || !m.arrivesInTime);
  // Sales simulation: stock is not checked, everything is to be procured.
  const procure = r.materials.length > 0 && r.materials.every((m: any) => m.supplyCheck === 'NOT_CHECKED');
  // Shortage value only when the user may see costs and every short line has a unit cost.
  const valued = r.cost && short.length > 0 && short.every((m: any) => m.unitCost !== null && m.unitCost !== undefined);
  const shortValue = valued ? short.reduce((t: number, m: any) => t + m.shortage * m.unitCost, 0) : null;
  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-5 gap-3">
      <Kpi icon={CalendarCheck} label="Estimated completion" value={s.estimatedFinish ?? '—'} tone={s.estimatedFinish ? (late ? 'bad' : 'good') : 'warn'}
        sub={`Target ${s.targetEnd} · ${late ? `${s.scheduleVarianceWorkingDays} working day(s) late` : `${Math.abs(s.scheduleVarianceWorkingDays ?? 0)} working day(s) to spare`}`} />
      <Kpi icon={Users} label="People required / available" value={`${fmt(s.requiredHeadcount, 0)} / ${s.availableHeadcount ?? '—'}`}
        tone={mp?.additionalWorkersNeeded ? 'bad' : mp?.additionalWorkersNeeded === 0 ? 'good' : 'warn'}
        sub={`${fmt(mp?.requiredFte?.value)} FTE${mp?.additionalWorkersNeeded ? ` · ${mp.additionalWorkersNeeded} more needed` : ''}`} />
      <Kpi icon={Clock} label="Total labour hours" value={fmt(s.totalLaborHours)} sub={`Line pace ${fmt(s.lineThroughputPerDay)} units/day`} />
      {procure ? (
        <Kpi icon={PackageX} label="Materials to procure" tone={short.length ? 'bad' : 'neutral'}
          value={`${s.materialLines} item${s.materialLines > 1 ? 's' : ''}`}
          sub={short.length ? `${short.length} arrive after they are needed` : 'Stock not checked (sales simulation)'} />
      ) : (
      <Kpi icon={PackageX} label="Material shortage" tone={short.length ? 'bad' : s.materialLines ? 'good' : 'neutral'}
        value={!s.materialLines ? 'No materials' : short.length ? `${short.length} of ${s.materialLines} items` : 'None'}
        sub={short.length
          ? `${short.slice(0, 2).map((m: any) => `${m.code} short ${fmt(m.shortage, 0)}`).join(' · ')}${short.length > 2 ? ' …' : ''}${shortValue !== null ? ` · ${money(shortValue, cur)}` : ''}`
          : s.materialLines ? 'All covered in time' : 'None defined for this scenario'} />
      )}
      <Kpi icon={Wallet} label="Estimated cost" value={s.estimatedCost === null ? 'Hidden' : money(s.estimatedCost, cur)} tone={s.estimatedCost !== null && !s.costComplete ? 'warn' : 'neutral'}
        sub={s.estimatedCost === null ? 'Requires cost permission'
          : r.cost?.quote?.price != null ? `Quote ${money(r.cost.quote.price, cur)}${r.cost.quote.marginPct != null ? ` · margin ${fmt(r.cost.quote.marginPct)}%` : ''}`
          : s.costComplete ? `${money(r.cost?.costPerUnit, cur)} per unit` : 'Incomplete — see Cost estimate'} />
    </div>
  );
}

function RisksView({ r }: { r: any }) {
  return (
    <div className="space-y-4">
      <div className="grid lg:grid-cols-2 gap-4">
        <Section title="Risks and recommended actions">
          {!r.risks.length ? <p className="text-sm text-muted-foreground">No risks found with the current inputs.</p> : (
            <ul className="space-y-3">
              {r.risks.map((x: any, i: number) => (
                <li key={i} className="flex gap-2.5">
                  <span className={cn('mt-1.5 h-2 w-2 rounded-full shrink-0', x.level === 'HIGH' ? 'bg-destructive' : x.level === 'MEDIUM' ? 'bg-warning' : 'bg-border-strong')} />
                  <div className="text-sm">
                    <p className="text-foreground"><span className="text-xs text-muted-foreground mr-1.5">{x.area}</span>{x.message}</p>
                    <p className="text-xs text-muted-foreground mt-0.5">{x.action}</p>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </Section>
        <div className="space-y-4">
          <Section title="Readiness checklist" hint="Planning readiness only. Execution needs the normal operational approvals.">
            <ul className="space-y-2">
              {r.readiness.map((x: any) => (
                <li key={x.key} className="flex gap-2 text-sm">
                  {x.status === 'MET' ? <CheckCircle2 className="h-4 w-4 text-primary mt-0.5 shrink-0" /> : x.status === 'UNKNOWN' ? <CircleHelp className="h-4 w-4 text-muted-foreground mt-0.5 shrink-0" /> : <AlertTriangle className="h-4 w-4 text-warning-foreground mt-0.5 shrink-0" />}
                  <div><p className="text-foreground">{x.label}</p><p className="text-xs text-muted-foreground">{x.detail}</p></div>
                </li>
              ))}
            </ul>
          </Section>
          {!!r.whatIfs?.length && (
            <Section title="Alternatives to consider" hint="Each re-runs the calculation with one change. Nothing is applied — create a scenario to adopt one.">
              <table className="w-full text-sm">
                <thead><tr className="text-left text-xs text-muted-foreground"><th className="pb-2 font-medium">Change</th><th className="pb-2 font-medium">Finish</th><th className="pb-2 font-medium">People</th></tr></thead>
                <tbody className="divide-y divide-border">
                  {r.whatIfs.map((w: any) => (
                    <tr key={w.key}>
                      <td className="py-2 pr-2"><p className="text-foreground">{w.label}</p><p className="text-xs text-muted-foreground">{w.tradeOff}</p></td>
                      <td className="py-2 whitespace-nowrap"><span className={w.meetsTarget ? 'text-primary' : 'text-foreground-secondary'}>{w.finishDate ?? '—'}</span></td>
                      <td className="py-2">{fmt(w.requiredHeadcount, 0)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </Section>
          )}
        </div>
      </div>
    </div>
  );
}

export const STAGE_ICON: Record<string, LucideIcon> = { RECV: PackageOpen, INSP: Search, REPAIR: Wrench, QA: ShieldCheck, PACK: Package, DISP: Truck, SHIP: Truck, PICK: ListChecks, PUT: Warehouse, GRADE: ClipboardCheck, CLEAN: Sparkles, REWORK: Hammer };

type StageState = 'ON_TRACK' | 'AT_RISK' | 'DELAYED';
const STATE: Record<StageState, { label: string; dot: string; rule: string }> = {
  ON_TRACK: { label: 'On track', dot: 'bg-primary', rule: 'finishes by the target' },
  AT_RISK: { label: 'At risk', dot: 'bg-warning', rule: 'bottleneck or waiting for materials' },
  DELAYED: { label: 'Delayed', dot: 'bg-destructive', rule: 'finishes after the target' },
};
function stageState(s: any, target: string): StageState {
  if (s.finishDate > target) return 'DELAYED';
  if (s.isBottleneck || s.startBoundBy === 'MATERIAL') return 'AT_RISK';
  return 'ON_TRACK';
}

/** Stages left to right; stages that can run at the same time are stacked in one column. */
function WorkflowStrip({ r }: { r: any }) {
  const stages = r.stages;
  const levels = Math.max(...stages.map((s: any) => s.level)) + 1;
  const cols = Array.from({ length: levels }, (_, l) => stages.filter((s: any) => s.level === l));
  const target = r.summary.targetEnd;
  const lastHour = Math.max(...stages.map((s: any) => s.finishHour));
  const spanDays = lastHour / r.calendar.clockHoursPerDay;
  const late = (r.summary.scheduleVarianceWorkingDays ?? 0) > 0;
  const space = r.summary.spaceStatus;
  return (
    <Section title="Project workflow" action={
      <div className="flex flex-wrap gap-3 text-[11px] text-muted-foreground">
        {(Object.keys(STATE) as StageState[]).map((k) => <span key={k} className="inline-flex items-center gap-1.5" title={STATE[k].rule}><span className={cn('h-2 w-2 rounded-full', STATE[k].dot)} />{STATE[k].label}</span>)}
      </div>
    }>
      <div className="overflow-x-auto">
        <div className="flex items-center min-w-max pb-1">
          {cols.map((col, l) => (
            <div key={l} className="flex items-center">
              {l > 0 && <ChevronRight className="h-4 w-4 text-muted-foreground mx-1.5 shrink-0" />}
              <div className="flex flex-col gap-2">
                {col.map((s: any) => {
                  const Icon = STAGE_ICON[s.key] ?? Circle;
                  const st = STATE[stageState(s, target)];
                  return (
                    <div key={s.key} title={`${s.startDate} → ${s.finishDate} · ${st.rule}`}
                      className={cn('w-36 rounded-lg border bg-card px-3 py-2.5 text-center', s.isBottleneck ? 'border-warning-border' : r.criticalPath.includes(s.key) ? 'border-success-border' : 'border-border')}>
                      <Icon className="h-5 w-5 text-primary mx-auto" />
                      <p className="text-sm font-medium text-foreground mt-1.5 truncate">{s.name}</p>
                      <p className="text-xs text-foreground-secondary mt-0.5">{fmt(s.processedQty, 0)} units</p>
                      <p className="text-[11px] text-muted-foreground">{fmt(s.durationWorkingDays, 1)} working day(s)</p>
                      <p className="mt-1.5 inline-flex items-center gap-1 text-[11px] text-foreground-secondary"><span className={cn('h-1.5 w-1.5 rounded-full', st.dot)} />{s.isBottleneck ? 'Bottleneck' : st.label}</p>
                    </div>
                  );
                })}
              </div>
            </div>
          ))}
        </div>
      </div>
      <p className="text-[11px] text-muted-foreground mt-2">Units = units processed including rework. Green border = critical path; amber = bottleneck. Stacked stages can run at the same time.</p>
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 mt-4 pt-4 border-t border-border">
        <Foot icon={CalendarRange} label="Total duration" value={`${fmt(spanDays, 1)} working days`} sub={`${r.summary.plannedStart} → ${r.summary.estimatedFinish ?? '—'}`} />
        <Foot icon={Gauge} label="Line pace (bottleneck)" value={`${fmt(r.summary.lineThroughputPerDay)} units/day`} sub={r.summary.bottleneckStage ?? undefined} />
        <Foot icon={Warehouse} label="Warehouse space" value={space === 'OK' ? 'Sufficient' : space === 'NOT_CHECKED' ? 'Not checked' : space.charAt(0) + space.slice(1).toLowerCase()} tone={space === 'OK' ? 'good' : space === 'INCOMPLETE' || space === 'NOT_CHECKED' ? 'warn' : 'bad'} />
        <Foot icon={late ? AlertTriangle : CheckCircle2} label="Schedule" value={late ? 'Behind target' : 'Meets target'} tone={late ? 'bad' : 'good'} sub={RUN_STATUS[r.overallStatus]?.label} />
      </div>
    </Section>
  );
}

function Foot({ icon: Icon, label, value, sub, tone = 'neutral' }: { icon: LucideIcon; label: string; value: React.ReactNode; sub?: string; tone?: Tone }) {
  return (
    <div className="flex gap-2.5 min-w-0">
      <Icon className="h-5 w-5 text-primary shrink-0 mt-0.5" />
      <div className="min-w-0">
        <p className="text-[11px] text-muted-foreground">{label}</p>
        <p className={cn('text-sm font-semibold', TONE[tone])}>{value}</p>
        {sub && <p className="text-[11px] text-muted-foreground truncate">{sub}</p>}
      </div>
    </div>
  );
}

function Gantt({ r }: { r: any }) {
  const start = new Date(`${r.summary.plannedStart}T00:00:00Z`).getTime();
  const end = Math.max(new Date(`${r.summary.estimatedFinish}T00:00:00Z`).getTime(), new Date(`${r.summary.targetEnd}T00:00:00Z`).getTime()) + 86_400_000;
  const pct = (d: string, endOfDay = false) => ((new Date(`${d}T00:00:00Z`).getTime() + (endOfDay ? 86_400_000 : 0) - start) / (end - start)) * 100;
  const target = pct(r.summary.targetEnd, true);
  return (
    <div className="space-y-1.5">
      {r.stages.map((s: any) => (
        <div key={s.key} className="flex items-center gap-3">
          <div className="w-36 shrink-0 text-xs text-foreground-secondary truncate">{s.name}</div>
          <div className="relative flex-1 h-6 bg-background rounded">
            <div className="absolute top-0 bottom-0 border-l border-dashed border-danger-border" style={{ left: `${target}%` }} />
            <div className={cn('absolute top-1 bottom-1 rounded', s.isCritical ? 'bg-primary' : 'bg-border-strong')}
              style={{ left: `${pct(s.startDate)}%`, width: `${Math.max(1, pct(s.finishDate, true) - pct(s.startDate))}%` }}
              title={`${s.startDate} → ${s.finishDate}`} />
          </div>
          <div className="w-44 shrink-0 text-[11px] text-muted-foreground">{s.startDate} → {s.finishDate}</div>
        </div>
      ))}
      <p className="text-[11px] text-muted-foreground pl-40">Dashed line = target date. Green = critical stages.</p>
    </div>
  );
}

const BOUND: Record<string, string> = { START: 'Project start', MATERIAL: 'Waiting for materials', OWN_CAPACITY: 'Own capacity' };
const bound = (b: string) => BOUND[b] ?? (b.startsWith('PREDECESSOR:') ? `After ${b.split(':')[1]}` : b.startsWith('LAST_BATCH_FROM:') ? `Last batch from ${b.split(':')[1]}` : b);

function WorkflowView({ r }: { r: any }) {
  const [open, setOpen] = useState<string | null>(null);
  return (
    <div className="space-y-4">
      <Section title="Timeline"><Gantt r={r} /></Section>
      <Section title="Milestones">
        <div className="flex flex-wrap gap-2">
          {r.milestones.map((m: any, i: number) => <Pill key={i} className="bg-card border-border text-foreground-secondary">{m.label} · {m.date}</Pill>)}
        </div>
      </Section>
      <Section title="Stage throughput" hint="Click a row to see the formulas.">
        <div className="overflow-x-auto">
          <table className="w-full text-sm min-w-[900px]">
            <thead className="bg-background"><tr className="text-left text-xs uppercase text-muted-foreground">
              {['Stage', 'Input', 'Rework', 'Scrap', 'Min/unit', 'Capacity/day', 'Duration (h)', 'Start', 'Finish', 'Start bound by', 'Queue est.'].map((h) => <th key={h} className="px-3 py-2.5 font-medium">{h}</th>)}
            </tr></thead>
            <tbody className="divide-y divide-border">
              {r.stages.map((s: any) => (
                <Fragment key={s.key}>
                  <tr className="cursor-pointer hover:bg-muted/60" onClick={() => setOpen(open === s.key ? null : s.key)} tabIndex={0} onKeyDown={keyActivate}>
                    <td className="px-3 py-2.5 font-medium text-foreground">{s.name}{s.isBottleneck && <span className="ml-1.5 text-[11px] text-warning-foreground">bottleneck</span>}</td>
                    <td className="px-3 py-2.5">{s.inputQty}</td><td className="px-3 py-2.5">{s.reworkQty}</td><td className="px-3 py-2.5">{s.scrapQty}</td>
                    <td className="px-3 py-2.5">{fmt(s.laborMinutesPerUnit)}</td><td className="px-3 py-2.5">{fmt(s.capacityPerDay)}</td>
                    <td className="px-3 py-2.5">{fmt(s.durationClockHours)}</td><td className="px-3 py-2.5 text-xs">{s.startDate}</td><td className="px-3 py-2.5 text-xs">{s.finishDate}</td>
                    <td className="px-3 py-2.5 text-xs">{bound(s.startBoundBy)}</td><td className="px-3 py-2.5">{s.queueEstimate}</td>
                  </tr>
                  {open === s.key && (
                    <tr><td colSpan={11} className="px-3 py-3 bg-background/60 space-y-2">
                      {s.explain.map((e: any, i: number) => <Explain key={i} formula={e.formula} detail={e.detail} />)}
                      <p className="text-[11px] text-muted-foreground">Finish bound by: {bound(s.finishBoundBy)}{s.materialReadyDate ? ` · materials ready ${s.materialReadyDate}` : ''}</p>
                    </td></tr>
                  )}
                </Fragment>
              ))}
            </tbody>
          </table>
        </div>
      </Section>
    </div>
  );
}

function ManpowerView({ r, cur }: { r: any; cur: string }) {
  const m = r.manpower;
  return (
    <div className="space-y-4">
      <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-3">
        <Stat label="Total labour hours" value={fmt(m.totalLaborHours)} />
        <Stat label="Required FTE" value={fmt(m.requiredFte.value)} sub={`over ${m.windowWorkingDays} working days`} />
        <Stat label="Headcount required" value={m.requiredHeadcount} sub={`If each stage had its own crew: ${m.dedicatedCrewHeadcount}`} />
        <Stat label="Additional workers needed" value={m.additionalWorkersNeeded ?? 'Unknown'} tone={m.additionalWorkersNeeded ? 'bad' : m.additionalWorkersNeeded === 0 ? 'good' : 'warn'}
          sub={m.availableHeadcount === null ? 'Available headcount not entered' : `${m.availableHeadcount} available (${fmt(m.effectiveAvailable)} after absence)`} />
      </div>
      <Section title="How the headcount is calculated" hint="People move between stages over time, so sequential stages share people. Stages running at the same time add up — nobody does two tasks at once.">
        <div className="space-y-3">
          {[m.requiredFte, m.headcountByHours, m.peakCrewPerShift, m.headcountBySchedule].map((e: any, i: number) => <Explain key={i} formula={e.formula} detail={e.detail} />)}
          <p className="text-xs text-foreground-secondary">Required headcount = the larger of the hours-based and schedule-based figures = <b>{m.requiredHeadcount}</b>.</p>
          {m.capacityGapHours !== null && <p className="text-xs text-foreground-secondary">Hour gap to the target with available people: <b>{fmt(m.capacityGapHours)} h</b> · workforce utilization {fmt(m.workforceUtilizationPct)}%.</p>}
          {m.staffingLimitedNote && <p className="text-xs text-warning-foreground bg-warning-subtle rounded-md px-3 py-2">{m.staffingLimitedNote}</p>}
          {m.overtime && <p className="text-xs text-foreground-secondary">Overtime: {fmt(m.overtime.hoursNeeded)} h needed, {fmt(m.overtime.hoursAvailable)} h available ({m.overtime.coversHourGap ? 'covers' : 'does not cover'} the hour gap). {m.overtime.note}</p>}
        </div>
      </Section>
      <div className="grid lg:grid-cols-2 gap-4">
        <Section title="Workload by stage">
          <table className="w-full text-sm">
            <thead><tr className="text-left text-xs uppercase text-muted-foreground"><th className="pb-2 font-medium">Stage</th><th className="pb-2 font-medium">Skill</th><th className="pb-2 font-medium">Hours</th><th className="pb-2 font-medium">Share</th><th className="pb-2 font-medium">Crew/shift</th>{r.cost && <th className="pb-2 font-medium">Labour</th>}</tr></thead>
            <tbody className="divide-y divide-border">
              {m.byStage.map((s: any) => (
                <tr key={s.key}>
                  <td className="py-2">{s.name}</td><td className="py-2 text-muted-foreground">{s.skill}</td><td className="py-2">{fmt(s.laborHours)}</td>
                  <td className="py-2"><div className="flex items-center gap-2"><div className="h-1.5 w-16 bg-muted rounded"><div className="h-1.5 bg-primary rounded" style={{ width: `${s.sharePct}%` }} /></div><span className="text-xs text-muted-foreground">{fmt(s.sharePct, 0)}%</span></div></td>
                  <td className="py-2">{s.crewPerShift}</td>
                  {r.cost && <td className="py-2 text-xs">{money(r.cost.byStage.find((c: any) => c.key === s.key)?.labor, cur)}</td>}
                </tr>
              ))}
            </tbody>
          </table>
        </Section>
        <Section title="By skill and shift">
          <table className="w-full text-sm">
            <thead><tr className="text-left text-xs uppercase text-muted-foreground"><th className="pb-2 font-medium">Skill</th><th className="pb-2 font-medium">Hours</th><th className="pb-2 font-medium">Peak crew/shift</th><th className="pb-2 font-medium">Headcount</th></tr></thead>
            <tbody className="divide-y divide-border">
              {m.bySkill.map((s: any) => <tr key={s.skill}><td className="py-2">{s.skill}</td><td className="py-2">{fmt(s.laborHours)}</td><td className="py-2">{s.peakCrewPerShift}</td><td className="py-2">{s.headcount}</td></tr>)}
            </tbody>
          </table>
          <p className="text-xs text-muted-foreground mt-3">{m.byShift.map((s: any) => `Shift ${s.shift}: ${s.peakCrew} people at peak`).join(' · ')}</p>
        </Section>
      </div>
    </div>
  );
}

function MaterialsView({ r, cur }: { r: any; cur: string }) {
  if (!r.materials.length) return <Section title="Materials"><p className="text-sm text-muted-foreground">No materials defined for this scenario.</p></Section>;
  return (
    <Section title="Material requirements and availability" hint={r.materials.every((m: any) => m.supplyCheck === 'NOT_CHECKED')
      ? 'Sales simulation: stock is not read, so every quantity is shown as to be procured. Lead times are counted from the day of the calculation.'
      : 'Source: manually defined project list. Stock figures are for the planning warehouse at the time of the run.'}>
      <div className="space-y-3">
        {r.materials.map((m: any) => m.supplyCheck === 'NOT_CHECKED' ? <ProcureCard key={m.productId || m.code} m={m} cur={cur} /> : (
          <div key={m.productId} className="rounded-lg border border-border p-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <p className="text-sm font-medium text-foreground">{m.code} <span className="text-muted-foreground font-normal">{m.name}</span></p>
                <p className="text-[11px] text-muted-foreground">{m.source === 'MANUAL' ? 'Manually defined' : m.source} · {m.demandType === 'PLAN_APPROVED' ? 'Confirmed planning demand' : 'Planned (forecast) demand'} · used at {m.stages.join(', ')}</p>
              </div>
              {m.shortage > 0 || !m.arrivesInTime
                ? <Pill className="bg-danger-subtle text-danger-foreground border-danger-border">Short {m.shortage} {m.unit}{!m.arrivesInTime ? ' · late' : ''}</Pill>
                : <Pill className="bg-accent text-primary border-success-border">Covered</Pill>}
            </div>
            <div className="grid grid-cols-3 sm:grid-cols-6 lg:grid-cols-12 gap-2 mt-3 text-xs">
              {[
                ['Total need', m.totalRequirement], ['On hand', m.onHand], ['Reserved', m.reserved], ['Safety stock', m.safetyStock],
                ['Pending requests', m.pendingRequestDemand], ['Other plans', m.otherPlanDemand], ['Net available', m.netAvailable], ['Net requirement', m.netRequirement],
                ['Inbound in time', m.eligibleInbound], ['Required by', m.requiredByDate], ['Covered on', m.coverageDate ?? 'unknown'], ['Suggest', m.suggestedReplenishment],
              ].map(([k, v]) => <div key={k as string}><p className="text-muted-foreground">{k}</p><p className="text-foreground font-medium">{typeof v === 'number' ? fmt(v) : v}</p></div>)}
            </div>
            {!!m.inbound.length && (
              <div className="mt-2 flex flex-wrap gap-1.5">
                {m.inbound.map((i: any, idx: number) => (
                  <Pill key={idx} className={i.arrivesInTime ? 'bg-card border-border text-foreground-secondary' : 'bg-warning-subtle border-warning-border text-warning-foreground'}>
                    {i.source === 'MANUAL' ? 'Expected' : 'In inspection'} {i.quantity} on {i.expectedDate} · {i.reference}{i.arrivesInTime ? '' : ' (late)'}
                  </Pill>
                ))}
              </div>
            )}
            <p className="text-xs text-foreground-secondary mt-2">{m.explanation}</p>
            {m.totalCost !== null && <p className="text-[11px] text-muted-foreground mt-1">{money(m.unitCost, cur)} × {m.totalRequirement} = {money(m.totalCost, cur)} ({m.unitCostSource === 'MANUAL_ESTIMATE' ? 'manual estimate' : 'Product Master standard cost'})</p>}
          </div>
        ))}
      </div>
    </Section>
  );
}

/** A material in a sales simulation: nothing is netted against stock. */
function ProcureCard({ m, cur }: { m: any; cur: string }) {
  return (
    <div className="rounded-lg border border-border p-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <p className="text-sm font-medium text-foreground">{m.code}{m.name !== m.code && <span className="text-muted-foreground font-normal"> {m.name}</span>}</p>
          <p className="text-[11px] text-muted-foreground">{m.productId ? 'Product Master item' : 'Free-text item'} · stock not checked · used at {m.stages.join(', ')}</p>
        </div>
        {!m.arrivesInTime
          ? <Pill className="bg-danger-subtle text-danger-foreground border-danger-border">Arrives after it is needed</Pill>
          : <Pill className="bg-background text-foreground-secondary border-border">To procure {fmt(m.suggestedReplenishment, 0)} {m.unit}</Pill>}
      </div>
      <div className="grid grid-cols-3 sm:grid-cols-6 gap-2 mt-3 text-xs">
        {[
          ['Total need', m.totalRequirement], ['To procure', m.suggestedReplenishment], ['Required by', m.requiredByDate],
          ['Lead time', m.leadTimeDays === null ? 'not entered' : `${m.leadTimeDays} days`], ['Arrives if ordered today', m.coverageDate ?? 'not checked'], ['Order by', m.orderByDate ?? '—'],
        ].map(([k, v]) => <div key={k as string}><p className="text-muted-foreground">{k}</p><p className="text-foreground font-medium">{typeof v === 'number' ? fmt(v) : v}</p></div>)}
      </div>
      <p className="text-xs text-foreground-secondary mt-2">{m.explanation}</p>
      {m.totalCost !== null && <p className="text-[11px] text-muted-foreground mt-1">{money(m.unitCost, cur)} × {m.totalRequirement} = {money(m.totalCost, cur)} ({m.unitCostSource === 'MANUAL_ESTIMATE' ? 'manual estimate' : 'Product Master standard cost'})</p>}
    </div>
  );
}

function SpaceView({ r }: { r: any }) {
  return (
    <Section title="Warehouse capacity" hint="Storage, staging and work areas are separate spaces and are checked separately.">
      <div className="grid md:grid-cols-2 gap-3">
        {r.space.map((s: any) => {
          const pct = s.utilizationPct;
          return (
            <div key={s.key} className="rounded-lg border border-border p-3">
              <div className="flex items-center justify-between">
                <p className="text-sm font-medium text-foreground">{s.label}</p>
                <Pill className={s.status === 'OK' ? 'bg-accent text-primary border-success-border' : s.status === 'INCOMPLETE' || s.status === 'NOT_CHECKED' ? 'bg-background text-muted-foreground border-border' : s.status === 'RISK' ? 'bg-warning-subtle text-warning-foreground border-warning-border' : 'bg-danger-subtle text-danger-foreground border-danger-border'}>
                  {s.status === 'OK' ? 'Sufficient' : s.status === 'INCOMPLETE' ? 'Incomplete data' : s.status === 'NOT_CHECKED' ? 'Not checked' : s.status === 'RISK' ? 'At risk' : `Short ${fmt(s.shortfall)} ${s.unit}`}
                </Pill>
              </div>
              {s.status === 'NOT_CHECKED'
                ? <p className="text-xs text-foreground-secondary mt-2">Required <b>{fmt(s.required)}</b> {s.unit} <span className="text-muted-foreground">(no warehouse chosen — enter the available space under Space &amp; cost to check it)</span></p>
                : <p className="text-xs text-foreground-secondary mt-2">Required <b>{fmt(s.required)}</b> · available <b>{fmt(s.available)}</b> {s.unit} <span className="text-muted-foreground">({s.availableSource === 'WMS' ? 'from WMS' : s.availableSource === 'MANUAL_OVERRIDE' ? 'entered manually' : 'no data'})</span></p>}
              {pct !== null && <div className="h-1.5 bg-muted rounded mt-2"><div className={cn('h-1.5 rounded', pct > 100 ? 'bg-destructive' : s.status === 'RISK' ? 'bg-warning' : 'bg-primary')} style={{ width: `${Math.min(100, pct)}%` }} /></div>}
              <div className="mt-2"><Explain formula={s.formula} detail={s.detail} /></div>
            </div>
          );
        })}
      </div>
    </Section>
  );
}

function CostView({ r }: { r: any }) {
  const c = r.cost;
  if (!c) return <Section title="Cost"><p className="text-sm text-muted-foreground">You do not have permission to see costs for this project.</p></Section>;
  return (
    <div className="grid lg:grid-cols-2 gap-4">
      {c.quote && <QuoteCard q={c.quote} />}
      <Section title={`Estimated cost (${c.currency})`} hint={c.note}>
        <table className="w-full text-sm">
          <tbody className="divide-y divide-border">
            {c.lines.map((l: any, i: number) => (
              <tr key={i}><td className="py-2"><p className="text-foreground">{l.label}</p><p className="text-[11px] text-muted-foreground">{l.basis}</p></td>
                <td className="py-2 text-right whitespace-nowrap">{l.amount === null ? <span className="text-muted-foreground">missing</span> : money(l.amount, c.currency)}{l.status === 'MISSING' && l.amount !== null && <span className="text-[11px] text-warning-foreground block">partial</span>}</td></tr>
            ))}
            <tr className="font-semibold"><td className="py-2">Total{!c.complete && <span className="text-xs font-normal text-warning-foreground ml-2">incomplete</span>}</td><td className="py-2 text-right">{money(c.total, c.currency)}</td></tr>
            <tr><td className="py-1 text-muted-foreground text-xs">Per delivered unit</td><td className="py-1 text-right text-xs">{money(c.costPerUnit, c.currency)}</td></tr>
          </tbody>
        </table>
        {!!c.missing.length && <p className="text-xs text-warning-foreground bg-warning-subtle rounded-md px-3 py-2 mt-3">Missing: {c.missing.join('; ')}</p>}
      </Section>
      <Section title="Cost by stage">
        <table className="w-full text-sm">
          <thead><tr className="text-left text-xs uppercase text-muted-foreground"><th className="pb-2 font-medium">Stage</th><th className="pb-2 font-medium text-right">Labour</th><th className="pb-2 font-medium text-right">Material</th></tr></thead>
          <tbody className="divide-y divide-border">
            {c.byStage.map((s: any) => <tr key={s.key}><td className="py-2">{s.name}</td><td className="py-2 text-right">{money(s.labor, c.currency)}</td><td className="py-2 text-right">{money(s.material, c.currency)}</td></tr>)}
          </tbody>
        </table>
      </Section>
    </div>
  );
}

/** Internal quote view: price, cost basis and margin. Never shown on the customer summary. */
function QuoteCard({ q }: { q: any }) {
  const cur = q.currency;
  const method = { MARGIN: 'Margin on price', MARKUP: 'Markup on cost', FIXED: 'Fixed selling price' }[q.method as string];
  return (
    <Section title={`Quoted price (${cur})`} hint={`${method}. ${q.formula}`} className="lg:col-span-2">
      {q.price === null ? (
        <p className="text-sm text-warning-foreground bg-warning-subtle rounded-md px-3 py-2">No price yet: {q.reason}</p>
      ) : (
        <>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-sm">
            {[
              ['Price (excl. VAT)', money(q.price, cur), `${money(q.pricePerUnit, cur)} per unit`],
              ['Cost incl. contingency', money(q.costWithContingency, cur), q.contingencyPct ? `${money(q.costBase, cur)} + ${q.contingencyPct}% (${money(q.contingencyAmount, cur)})` : 'No contingency'],
              ['Margin', q.marginAmount === null ? 'not checked' : money(q.marginAmount, cur), q.marginPct === null ? 'Cost estimate incomplete' : `${fmt(q.marginPct)}% of price · ${fmt(q.markupPct)}% markup`],
              ['Price incl. VAT', q.priceIncludingVat === null ? '—' : money(q.priceIncludingVat, cur), q.vatPct === null ? 'VAT not shown' : `VAT ${q.vatPct}% = ${money(q.vatAmount, cur)}`],
            ].map(([k, v, sub]) => (
              <div key={k} className="rounded-lg border border-border px-3 py-2">
                <p className="text-xs text-muted-foreground">{k}</p>
                <p className={cn('font-semibold', k === 'Margin' && q.belowCost ? 'text-danger-foreground' : 'text-foreground')}>{v}</p>
                <p className="text-[11px] text-muted-foreground">{sub}</p>
              </div>
            ))}
          </div>
          {q.belowCost && <p className="text-xs text-danger-foreground bg-danger-subtle rounded-md px-3 py-2 mt-3">The selling price is below the estimated cost — this quote makes a loss.</p>}
          {q.reason && !q.belowCost && <p className="text-xs text-warning-foreground bg-warning-subtle rounded-md px-3 py-2 mt-3">{q.reason}</p>}
          <p className="text-[11px] text-muted-foreground mt-2">{q.validUntil ? `Valid until ${q.validUntil}. ` : ''}A planning quote only — not an order, invoice or accounting entry.</p>
        </>
      )}
    </Section>
  );
}

function AssumptionsView({ run }: { run: any }) {
  const r = run.result;
  const lay = run.data?.layout;
  return (
    <div className="grid lg:grid-cols-2 gap-4">
      <Section title="Assumptions applied">
        {!r.assumptions.length ? <p className="text-sm text-muted-foreground">No defaults were applied — every value was entered.</p>
          : <ul className="list-disc pl-5 space-y-1 text-sm text-foreground-secondary">{r.assumptions.map((a: string, i: number) => <li key={i}>{a}</li>)}</ul>}
      </Section>
      <Section title="Warnings and missing data">
        <ul className="space-y-1.5 text-sm">
          {[...r.warnings.map((w: any) => ({ ...w, k: 'w' })), ...r.missingData.map((w: any) => ({ ...w, k: 'm' }))].map((w: any, i: number) => (
            <li key={i} className="flex gap-2 text-foreground-secondary"><span className={cn('mt-1.5 h-2 w-2 rounded-full shrink-0', w.k === 'm' ? 'bg-border-strong' : 'bg-warning')} /><span><span className="text-xs text-muted-foreground mr-1">{w.area}</span>{w.message}</span></li>
          ))}
          {!r.warnings.length && !r.missingData.length && <li className="text-muted-foreground">None.</li>}
        </ul>
      </Section>
      <Section title="WMS data used (snapshot)" hint={`Read in one consistent transaction on ${r.asOf}. Stored with the run so it can be re-verified.`} className="lg:col-span-2">
        {lay && (
          <p className="text-xs text-foreground-secondary mb-3">
            Warehouse {lay.warehouseCode}: {lay.palletSlotCount} pallet/bulk slots ({lay.palletSlotFreeCapacity} free positions), {lay.otherSlotCount} other slots.
            Floor Plan: {lay.hasLayout ? `drawn in ${lay.layoutUnit}` : 'none'}; receiving {fmt(lay.receivingAreaM2)} m², dispatch {fmt(lay.dispatchAreaM2)} m², staging {fmt(lay.stagingAreaM2)} m², work {fmt(lay.workAreaM2)} m².
          </p>
        )}
        <p className="text-[11px] font-mono text-muted-foreground break-all">Input hash {run.inputHash}</p>
        <p className="text-[11px] text-muted-foreground mt-1">Flags: {r.flags.map((f: string) => FLAG[f] ?? f).join(', ') || 'none'}</p>
      </Section>
    </div>
  );
}
