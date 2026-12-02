"use client";

import { useEffect, useState, type ReactNode, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import {
  User,
  Ruler,
  Dumbbell,
  Sparkles,
  Footprints,
  CheckCircle2,
  ChevronRight,
} from "lucide-react";
import { useStore, type OnboardingData } from "@/store/useStore";
import { useAuth } from "@/store/useAuth";
import { api } from "@/lib/api/client";
import { cacheClear } from "@/lib/cache";
import { Button, Input } from "@/components/ui";
import { toast } from "@/components/Toast";

type Form = Record<string, string>;

const STEPS = [
  {
    key: "basics",
    title: "Welcome",
    subtitle: "Let's set up your athlete profile",
    icon: User,
  },
  {
    key: "body",
    title: "Body stats",
    subtitle: "Height, weight & measurements",
    icon: Ruler,
  },
  {
    key: "strength",
    title: "Strength",
    subtitle: "What can you do right now?",
    icon: Dumbbell,
  },
  {
    key: "skills",
    title: "Static holds",
    subtitle: "Your current holds",
    icon: Sparkles,
  },
  {
    key: "endurance",
    title: "Endurance",
    subtitle: "Running & skipping",
    icon: Footprints,
  },
  {
    key: "review",
    title: "All set",
    subtitle: "Review and start training",
    icon: CheckCircle2,
  },
];

/* ---------- layout helpers (keep every input aligned on every screen size) ---------- */

/** Label is always LEFT aligned, directly above its input.
 *  - 1 column (very small phones): natural height, no wasted gap.
 *  - 2+ columns: reserves two lines and sits at the bottom, so inputs line up
 *    even when one label wraps on a narrow screen. */
function FieldBox({
  label,
  htmlFor,
  children,
}: {
  label: string;
  htmlFor: string;
  children: ReactNode;
}) {
  return (
    <div className="flex w-full min-w-0 flex-col items-stretch gap-1.5 text-left">
      <div
        id={`${htmlFor}-lbl`}
        style={{ textAlign: "left", direction: "ltr" }}
        className="m-0 flex w-full items-end justify-start text-left text-[11px] font-semibold uppercase leading-tight tracking-[0.14em] text-muted min-[400px]:min-h-[2rem]"
      >
        {label}
      </div>
      {children}
    </div>
  );
}

/** 1 column on very small phones, 2 from ~400px, optionally 3 on tablets+. */
function Grid({ cols = 2, children }: { cols?: 2 | 3; children: ReactNode }) {
  return (
    <div
      className={
        cols === 3
          ? "grid w-full grid-cols-1 gap-3 min-[400px]:grid-cols-2 sm:grid-cols-3"
          : "grid w-full grid-cols-1 gap-3 min-[400px]:grid-cols-2"
      }
    >
      {children}
    </div>
  );
}

export default function Onboarding() {
  const user = useAuth((s) => s.user);
  const completeOnboarding = useStore((s) => s.completeOnboarding);
  const router = useRouter();
  const [step, setStep] = useState(0);
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState<Form>({ name: user?.name ?? "" });

  const set = (k: string, v: string) => setForm((f) => ({ ...f, [k]: v }));
  const num = (k: string) =>
    form[k] !== undefined && form[k] !== "" ? Number(form[k]) : undefined;

  const current = STEPS[step];
  const isLast = step === STEPS.length - 1;
  const progress = ((step + 1) / STEPS.length) * 100;

  // Scroll to top whenever the step changes (important on mobile)
  useEffect(() => {
    window.scrollTo({ top: 0, behavior: "smooth" });
  }, [step]);

  const canNext = () => {
    if (current.key === "basics") return (form.name?.trim().length ?? 0) > 0;
    if (current.key === "body") return !!num("heightCm") && !!num("weightKg");
    return true;
  };

  /** One consistent numeric field used on every step. */
  const numField = (
    key: string,
    label: string,
    opts: {
      placeholder?: string;
      step?: string;
      autoFocus?: boolean;
      decimal?: boolean;
    } = {},
  ) => (
    <FieldBox label={label} htmlFor={`f-${key}`}>
      <Input
        id={`f-${key}`}
        aria-labelledby={`f-${key}-lbl`}
        type="number"
        inputMode={opts.decimal ? "decimal" : "numeric"}
        min={0}
        step={opts.step}
        value={form[key] ?? ""}
        onChange={(e) => set(key, e.target.value)}
        placeholder={opts.placeholder}
        autoFocus={opts.autoFocus}
        className="h-11 w-full min-w-0 text-left text-base sm:text-sm"
      />
    </FieldBox>
  );

  const goNext = () => {
    if (!canNext()) return;
    if (isLast) void finish();
    else setStep((s) => s + 1);
  };

  const onSubmit = (e: FormEvent) => {
    e.preventDefault(); // Enter key = Continue
    goNext();
  };

  const finish = async () => {
    if (saving) return;
    const runKm = num("runKm");
    const runMin = num("runMin");
    const data: OnboardingData = {
      name: form.name.trim(),
      age: num("age"),
      heightCm: num("heightCm") ?? 181,
      weightKg: num("weightKg") ?? 70,
      waist: num("waist"),
      chest: num("chest"),
      shoulders: num("shoulders"),
      arms: num("arms"),
      thighs: num("thighs"),
      pullUps: num("pullUps"),
      dips: num("dips"),
      pushUps: num("pushUps"),
      squats: num("squats"),
      lSitSeconds: num("lSitSeconds"),
      wallHandstandSeconds: num("wallHandstandSeconds"),
      runKm,
      runMin,
      skipMax: num("skipMax"),
      skipMin: num("skipMin"),
    };
    const skipCount = num("skipMax");
    const skipMinVal = num("skipMin");
    const runningStr =
      runKm != null && runMin != null ? `${runKm} km in ${runMin} min` : "";
    setSaving(true);
    completeOnboarding(data); // instant in-memory state for the UI
    // Persist to the backend BEFORE navigating so the dashboard loads real values.
    try {
      await api.provision();
      await api.saveProfile(
        {
          name: data.name,
          age: data.age,
          heightCm: data.heightCm,
          weightKg: data.weightKg,
          baselines: {
            pullUps: data.pullUps != null ? String(data.pullUps) : "",
            dips: data.dips != null ? String(data.dips) : "",
            pushUps: data.pushUps != null ? String(data.pushUps) : "",
            totalPushUps: "",
            lSitSeconds: data.lSitSeconds ?? 0,
            wallHandstandSeconds: data.wallHandstandSeconds ?? 0,
            running: runningStr,
            injuries: "",
          },
        },
        { onboarded: true },
      );
      const today = new Date().toISOString().slice(0, 10);
      const base: [string, number | undefined][] = [
        ["m-weight", data.weightKg],
        ["m-waist", data.waist],
        ["m-chest", data.chest],
        ["m-shoulders", data.shoulders],
        ["m-arms", data.arms],
        ["m-thighs", data.thighs],
        ["m-pullups", data.pullUps],
        ["m-dips", data.dips],
        ["m-pushups", data.pushUps],
        ["m-squats", data.squats],
        ["m-lsit", data.lSitSeconds],
        ["m-wallhs", data.wallHandstandSeconds],
      ];
      await Promise.all([
        ...base
          .filter(([, v]) => v != null && !Number.isNaN(v))
          .map(([id, v]) =>
            api.addMetricEntry({
              metricId: id,
              date: today,
              value: v as number,
            }),
          ),
        ...(runKm != null && runMin != null
          ? [
              api.addRun({
                date: today,
                distanceKm: runKm,
                durationMin: runMin,
              }),
            ]
          : []),
        ...((skipCount != null && skipCount > 0) ||
        (skipMinVal != null && skipMinVal > 0)
          ? [
              api.addSkip({
                date: today,
                skips: skipCount ?? 0,
                durationMin: skipMinVal ?? 0,
                rounds: 1,
                restSeconds: 0,
              }),
            ]
          : []),
      ]);
      cacheClear();
    } catch {
      /* non-fatal — provisioning also happens lazily on first screen load */
    }
    toast.success("Profile ready — welcome aboard!");
    router.replace("/");
  };

  const StepIcon = current.icon;

  return (
    <div className="flex min-h-[100dvh] items-start justify-center px-3 py-4 sm:items-center sm:px-4 sm:py-8">
      <div className="pointer-events-none fixed -right-40 -top-40 h-96 w-96 rounded-full bg-lime/10 blur-3xl" />
      <div className="relative w-full max-w-lg animate-fade-in">
        {/* Progress */}
        <div className="mb-4 sm:mb-5">
          <div className="mb-2 flex items-center justify-between text-[11px] font-semibold text-muted">
            <span>
              Step {step + 1} of {STEPS.length}
            </span>
            <span>{Math.round(progress)}%</span>
          </div>
          <div className="h-1.5 w-full overflow-hidden rounded-full bg-ink-500">
            <div
              className="h-full rounded-full bg-lime transition-all duration-300"
              style={{ width: `${progress}%` }}
            />
          </div>
        </div>

        <form
          onSubmit={onSubmit}
          style={{ textAlign: "left", direction: "ltr" }}
          className="card w-full p-4 text-left sm:p-6"
          noValidate
        >
          <div className="mb-5 flex items-center gap-3">
            <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-lime/12 text-lime">
              <StepIcon size={20} />
            </span>
            <div className="min-w-0">
              <h1 className="truncate text-lg font-bold text-white">
                {current.title}
              </h1>
              <p className="text-xs text-muted">{current.subtitle}</p>
            </div>
          </div>

          <div className="space-y-4">
            {current.key === "basics" && (
              <>
                <FieldBox label="Name" htmlFor="f-name">
                  <Input
                    id="f-name"
                    aria-labelledby="f-name-lbl"
                    value={form.name ?? ""}
                    onChange={(e) => set("name", e.target.value)}
                    placeholder="Your name"
                    autoFocus
                    className="h-11 w-full min-w-0 text-left text-base sm:text-sm"
                  />
                </FieldBox>
                {numField("age", "Age (optional)", { placeholder: "e.g. 24" })}
                <p className="rounded-xl bg-ink-800/50 p-3 text-xs text-muted">
                  We&apos;ll preload the 12-week programme and use your numbers to
                  personalise your dashboard. You can change anything later in
                  Settings.
                </p>
              </>
            )}

            {current.key === "body" && (
              <>
                <Grid>
                  {numField("heightCm", "Height (cm)", {
                    placeholder: "181",
                    autoFocus: true,
                  })}
                  {numField("weightKg", "Weight (kg)", {
                    placeholder: "70",
                    step: "0.1",
                    decimal: true,
                  })}
                </Grid>
                <div
                  style={{ textAlign: "left", direction: "ltr" }}
                  className="pt-1 text-left text-[11px] font-semibold uppercase tracking-[0.14em] text-muted"
                >
                  Measurements (cm · optional)
                </div>
                <Grid cols={3}>
                  {numField("waist", "Waist")}
                  {numField("chest", "Chest")}
                  {numField("shoulders", "Shoulders")}
                  {numField("arms", "Arms")}
                  {numField("thighs", "Thighs")}
                </Grid>
              </>
            )}

            {current.key === "strength" && (
              <>
                <p className="text-xs text-muted">
                  Enter your current best — leave blank if unsure. These become
                  your baseline on the dashboard and Progress tracker.
                </p>
                <Grid>
                  {numField("pullUps", "Pull-ups", {
                    placeholder: "max reps",
                    autoFocus: true,
                  })}
                  {numField("dips", "Dips", { placeholder: "max reps" })}
                  {numField("pushUps", "Push-ups", {
                    placeholder: "continuous",
                  })}
                  {numField("squats", "Squats", { placeholder: "max reps" })}
                </Grid>
              </>
            )}

            {current.key === "skills" && (
              <>
                <p className="text-xs text-muted">
                  How long can you hold these? (seconds · optional)
                </p>
                <Grid>
                  {numField("lSitSeconds", "L-sit (s)", {
                    placeholder: "e.g. 25",
                    autoFocus: true,
                  })}
                  {numField("wallHandstandSeconds", "Wall handstand (s)", {
                    placeholder: "e.g. 120",
                  })}
                </Grid>
              </>
            )}

            {current.key === "endurance" && (
              <>
                <p className="text-xs text-muted">
                  Your best recent run — any distance and the time it took
                  (optional).
                </p>
                <Grid>
                  {numField("runKm", "Distance (km)", {
                    placeholder: "e.g. 5",
                    step: "0.1",
                    decimal: true,
                    autoFocus: true,
                  })}
                  {numField("runMin", "Time (min)", {
                    placeholder: "e.g. 28",
                    step: "0.1",
                    decimal: true,
                  })}
                  {numField("skipMax", "Skips", { placeholder: "e.g. 300" })}
                  {numField("skipMin", "Skip time (min)", {
                    placeholder: "e.g. 10",
                    step: "0.1",
                    decimal: true,
                  })}
                </Grid>
              </>
            )}

            {current.key === "review" && (
              <div className="space-y-2">
                <ReviewRow label="Name" value={form.name} />
                <ReviewRow label="Age" value={form.age} />
                <ReviewRow
                  label="Height / Weight"
                  value={[
                    form.heightCm && `${form.heightCm} cm`,
                    form.weightKg && `${form.weightKg} kg`,
                  ]
                    .filter(Boolean)
                    .join(" · ")}
                />
                <ReviewRow
                  label="Pull-ups / Dips / Push-ups"
                  value={
                    [form.pullUps, form.dips, form.pushUps]
                      .filter((x) => x)
                      .join(" / ") || "—"
                  }
                />
                <ReviewRow
                  label="L-sit / Handstand"
                  value={
                    [
                      form.lSitSeconds && `${form.lSitSeconds}s`,
                      form.wallHandstandSeconds &&
                        `${form.wallHandstandSeconds}s`,
                    ]
                      .filter(Boolean)
                      .join(" · ") || "—"
                  }
                />
                <ReviewRow
                  label="Running / Skipping"
                  value={
                    [
                      form.runKm &&
                        form.runMin &&
                        `${form.runKm} km in ${form.runMin} min`,
                      (form.skipMax || form.skipMin) &&
                        `${form.skipMax || 0} skips${form.skipMin ? ` / ${form.skipMin} min` : ""}`,
                    ]
                      .filter(Boolean)
                      .join(" · ") || "—"
                  }
                />
                <p className="rounded-xl bg-lime/5 p-3 text-xs text-lime">
                  Looks good! We&apos;ll save these as your starting point so every
                  chart begins with real data.
                </p>
              </div>
            )}
          </div>

          {/* Nav */}
          <div className="mt-6 flex items-center justify-between gap-3">
            <Button
              type="button"
              variant="ghost"
              icon="ChevronLeft"
              disabled={step === 0 || saving}
              onClick={() => setStep((s) => s - 1)}
            >
              Back
            </Button>
            {isLast ? (
              <Button
                type="submit"
                variant="primary"
                icon="Check"
                disabled={saving}
              >
                {saving ? "Saving…" : "Start training"}
              </Button>
            ) : (
              <Button type="submit" variant="primary" disabled={!canNext()}>
                Continue <ChevronRight size={16} />
              </Button>
            )}
          </div>
        </form>

        {current.key !== "basics" && current.key !== "review" && (
          <div className="mt-3 text-center">
            <button
              type="button"
              onClick={() => setStep((s) => s + 1)}
              className="px-3 py-2 text-xs font-semibold text-muted hover:text-white"
            >
              Skip this step
            </button>
          </div>
        )}
      </div>
    </div>
  );
}

function ReviewRow({ label, value }: { label: string; value?: string }) {
  return (
    <div className="flex flex-col gap-0.5 rounded-lg border border-line bg-ink-800/40 px-3.5 py-2.5 text-left text-sm min-[400px]:flex-row min-[400px]:items-center min-[400px]:justify-between min-[400px]:gap-3">
      <span className="text-muted">{label}</span>
      <span className="break-words font-medium text-white min-[400px]:text-right">
        {value || "—"}
      </span>
    </div>
  );
}
