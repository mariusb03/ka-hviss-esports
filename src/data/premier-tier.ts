const bands = ["gray", "light-blue", "blue", "purple", "fuchsia", "red", "gold"];
export const tier = (value: number) => bands[Math.min(6, Math.floor(value / 5000))];
