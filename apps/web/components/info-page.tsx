import { Card } from '@doctordm/ui';
import { Construction } from 'lucide-react';
import type { ReactNode } from 'react';
import { PageHeader } from './page-header';

/** Simple content page. Pages whose feature is not built yet say so plainly. */
export function InfoPage({
  title,
  intro,
  children,
  comingSoon,
}: {
  title: string;
  intro?: string;
  children?: ReactNode;
  comingSoon?: string;
}) {
  return (
    <>
      <PageHeader title={title} intro={intro} breadcrumbs={[{ label: title }]} />
      <div className="mx-auto max-w-3xl space-y-6 px-4 py-10 sm:px-6">
        {comingSoon && (
          <Card className="flex gap-3 border-dashed bg-muted p-5 text-sm text-muted-foreground">
            <Construction className="h-5 w-5 shrink-0 text-primary" />
            <p>{comingSoon}</p>
          </Card>
        )}
        {children && (
          <div className="space-y-4 text-[15px] leading-relaxed text-muted-foreground [&_h2]:mt-8 [&_h2]:text-xl [&_h2]:font-semibold [&_li]:ml-5 [&_li]:list-disc [&_strong]:text-secondary [&_a]:font-medium [&_a]:text-primary [&_a]:underline">
            {children}
          </div>
        )}
      </div>
    </>
  );
}
