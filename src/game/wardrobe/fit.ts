/** Center, bounds, clockwise degrees and optional toe/thumb direction in source-frame pixels. */
export type FitBox = [cx: number, cy: number, width: number, height: number, angle?: number, facing?: -1 | 0 | 1];

export interface GarmentFit {
  vest: FitBox;
  scarf: FitBox;
  boots: FitBox[];
  gloves: FitBox[];
  back?: boolean;
  /** Facing ranges from left profile (-1) through straight ahead to right profile (+1). */
  face?: number;
  /** Foreground arms, hair or beard to preserve over the vest, in frame coordinates. */
  occlusion?: string;
  /** Foreground props that cross the feet during a stride. */
  bootOcclusion?: string;
}
