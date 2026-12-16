/** Заглушка, пока проверяем вход и загружаем данные. */
export function PageSkeleton({ rows = 5 }: { rows?: number }) {
  return (
    <div className="glass animate-pulse space-y-3 rounded-2xl p-5" aria-busy="true">
      {Array.from({ length: rows }, (_, i) => (
        <div key={i} className="bg-muted h-10 rounded-lg" />
      ))}
    </div>
  );
}
