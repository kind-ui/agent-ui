export const handlers = { onKeyDown: () => undefined };
export const List = ({ renderItem = (item: string) => <li>{item}</li> }) => renderItem("a");
export const Panel = ({ icon = <span /> }) => icon;
