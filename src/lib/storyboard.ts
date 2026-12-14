export type StoryboardFrame = {
  title: string;
  action: string;
  shot: string;
  duration_seconds: number;
  dialogue: string;
  sound: string;
  visual_prompt: string;
};

export type Storyboard = {
  title: string;
  logline: string;
  frames: StoryboardFrame[];
};
