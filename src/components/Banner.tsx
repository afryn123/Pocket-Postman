export function Banner({
  messages,
  tone,
}: {
  messages: string[];
  tone: 'error' | 'warning' | 'info';
}) {
  if (messages.length === 0) return null;
  return (
    <view className={`banner${tone === 'info' ? '' : ` banner-${tone}`}`}>
      {messages.map((message) => (
        <text key={message} className="banner-text">
          {message}
        </text>
      ))}
    </view>
  );
}
