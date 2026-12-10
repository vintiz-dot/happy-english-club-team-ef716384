import { Composition, Folder } from "remotion";
import { SCENES } from "./scenes";
import { TvScreen } from "./TvScreen";

export const Root: React.FC = () => (
  <Folder name="Reception-TV">
    {SCENES.map((s) => (
      <Composition
        key={s.id}
        id={s.id}
        component={TvScreen}
        defaultProps={{ pick: s.pick, at: s.at }}
        durationInFrames={s.seconds * 30}
        fps={30}
        width={1920}
        height={1080}
      />
    ))}
  </Folder>
);
