// Text put in on the first screen goes on to the paste screen, which shows what
// it found in it. The paste screen reads it while it mounts and clears it once
// it is on the screen, so a second visit starts empty.
let handed: string | null = null;

export const handOverText = (text: string): void => {
  handed = text;
};

export const peekHandedText = (): string | null => handed;

export const clearHandedText = (): void => {
  handed = null;
};
