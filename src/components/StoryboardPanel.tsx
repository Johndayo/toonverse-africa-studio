import { Camera, Clock3, ListPlus, LoaderCircle, MessageSquare, Sparkles, Volume2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import type { Storyboard } from "@/lib/storyboard";

type StoryboardPanelProps = {
  idea: string;
  onIdeaChange: (idea: string) => void;
  frameCount: number;
  onFrameCountChange: (count: number) => void;
  generating: boolean;
  storyboard: Storyboard | null;
  onGenerate: () => void;
  onAddFrames: () => void;
};

export function StoryboardPanel({
  idea,
  onIdeaChange,
  frameCount,
  onFrameCountChange,
  generating,
  storyboard,
  onGenerate,
  onAddFrames,
}: StoryboardPanelProps) {
  return (
    <div className="space-y-4 pb-4">
      <div>
        <label htmlFor="story-idea" className="text-sm font-bold">Your story idea</label>
        <Textarea
          id="story-idea"
          value={idea}
          onChange={event => onIdeaChange(event.target.value)}
          maxLength={2000}
          rows={4}
          placeholder="A young drummer in Accra discovers that her rhythm can wake the sleeping rain spirits…"
          className="mt-2 resize-none"
          disabled={generating}
        />
        <div className="mt-1 flex justify-between gap-3 text-xs text-muted-foreground">
          <span>Include a character, a goal and a little conflict.</span>
          <span>{idea.length}/2000</span>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <span className="mr-auto text-sm font-bold">Storyboard length</span>
        {[4, 6, 8].map(count => (
          <Button
            key={count}
            type="button"
            size="sm"
            variant={frameCount === count ? "default" : "outline"}
            onClick={() => onFrameCountChange(count)}
            disabled={generating}
            aria-pressed={frameCount === count}
          >
            {count} frames
          </Button>
        ))}
      </div>

      <Button
        type="button"
        className="w-full"
        onClick={onGenerate}
        disabled={generating || idea.trim().length < 20}
        aria-label="Generate storyboard"
      >
        {generating ? <LoaderCircle className="mr-2 h-4 w-4 animate-spin" /> : <Sparkles className="mr-2 h-4 w-4" />}
        {generating ? "Planning your frames…" : storyboard ? "Generate a new storyboard" : "Generate storyboard"}
      </Button>
      {idea.trim().length > 0 && idea.trim().length < 20 && (
        <p className="text-center text-xs text-muted-foreground">Add a little more detail to generate your storyboard.</p>
      )}

      {generating && (
        <p className="rounded-xl bg-secondary p-3 text-center text-sm text-secondary-foreground" role="status">
          Your story is being shaped into shots, actions and timing. This can take a moment.
        </p>
      )}

      {storyboard && !generating && (
        <section aria-live="polite" className="space-y-3">
          <div className="rounded-2xl border-2 border-foreground bg-secondary p-4 shadow-pop">
            <p className="mb-1 text-xs font-bold uppercase tracking-wider text-primary">Your storyboard</p>
            <h3 className="text-xl font-bold">{storyboard.title}</h3>
            <p className="mt-1 text-sm text-muted-foreground">{storyboard.logline}</p>
          </div>

          <ol className="space-y-3">
            {storyboard.frames.map((frame, index) => (
              <li key={`${index}-${frame.title}`} className="rounded-2xl border bg-background p-4">
                <div className="flex items-start gap-3">
                  <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-primary font-display text-lg font-bold text-primary-foreground">
                    {index + 1}
                  </span>
                  <div className="min-w-0 flex-1">
                    <h4 className="font-display font-bold">{frame.title}</h4>
                    <div className="mt-1 flex flex-wrap gap-x-3 gap-y-1 text-xs font-semibold text-muted-foreground">
                      <span className="inline-flex items-center gap-1"><Camera className="h-3.5 w-3.5" />{frame.shot}</span>
                      <span className="inline-flex items-center gap-1"><Clock3 className="h-3.5 w-3.5" />{frame.duration_seconds}s</span>
                    </div>
                  </div>
                </div>
                <p className="mt-3 text-sm">{frame.action}</p>
                <p className="mt-2 text-sm text-muted-foreground"><span className="font-semibold text-foreground">Draw:</span> {frame.visual_prompt}</p>
                {frame.dialogue && (
                  <p className="mt-2 flex gap-2 text-sm"><MessageSquare className="mt-0.5 h-4 w-4 shrink-0 text-primary" /><span>{frame.dialogue}</span></p>
                )}
                {frame.sound && (
                  <p className="mt-2 flex gap-2 text-sm"><Volume2 className="mt-0.5 h-4 w-4 shrink-0 text-accent" /><span>{frame.sound}</span></p>
                )}
              </li>
            ))}
          </ol>

          <Button type="button" className="w-full" onClick={onAddFrames}>
            <ListPlus className="mr-2 h-4 w-4" />Add {storyboard.frames.length} frames to timeline
          </Button>
          <p className="text-center text-xs text-muted-foreground">Blank frames are added after your current frame. Each one keeps its storyboard notes.</p>
        </section>
      )}
    </div>
  );
}
