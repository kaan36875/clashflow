// Small presentational building blocks shared by the three apps.
import React from 'react';
import Lozenge from '@atlaskit/lozenge';
import SectionMessage, { SectionMessageAction } from '@atlaskit/section-message';
import Spinner from '@atlaskit/spinner';
import Heading from '@atlaskit/heading';
import { token } from '@atlaskit/tokens';

export const space = {
  xs: token('space.050', '4px'),
  s: token('space.100', '8px'),
  m: token('space.200', '16px'),
  l: token('space.300', '24px'),
  xl: token('space.400', '32px'),
};

export const colors = {
  text: token('color.text', '#172B4D'),
  subtle: token('color.text.subtle', '#44546F'),
  subtlest: token('color.text.subtlest', '#626F86'),
  border: token('color.border', '#091E4224'),
  surface: token('elevation.surface', '#FFFFFF'),
  raised: token('elevation.surface.raised', '#FFFFFF'),
  sunken: token('elevation.surface.sunken', '#F7F8F9'),
  danger: token('color.text.danger', '#AE2E24'),
  success: token('color.text.success', '#216E4E'),
  link: token('color.link', '#0C66E4'),
  brand: token('color.background.brand.bold', '#0C66E4'),
};

export function Stack({ gap = 'm', children, style }: { gap?: keyof typeof space; children: React.ReactNode; style?: React.CSSProperties }) {
  return <div style={{ display: 'flex', flexDirection: 'column', gap: space[gap], ...style }}>{children}</div>;
}

export function Row({
  gap = 's',
  children,
  align = 'center',
  wrap = true,
  justify,
  style,
}: {
  gap?: keyof typeof space;
  children: React.ReactNode;
  align?: React.CSSProperties['alignItems'];
  wrap?: boolean;
  justify?: React.CSSProperties['justifyContent'];
  style?: React.CSSProperties;
}) {
  return (
    <div style={{ display: 'flex', gap: space[gap], alignItems: align, flexWrap: wrap ? 'wrap' : 'nowrap', justifyContent: justify, ...style }}>
      {children}
    </div>
  );
}

export function Card({ children, style, padding = 'm' }: { children: React.ReactNode; style?: React.CSSProperties; padding?: keyof typeof space }) {
  return (
    <div
      style={{
        background: colors.raised,
        border: `1px solid ${colors.border}`,
        borderRadius: token('radius.large', '8px'),
        boxShadow: token('elevation.shadow.raised', '0 1px 1px #091E4240'),
        padding: space[padding],
        ...style,
      }}
    >
      {children}
    </div>
  );
}

export function Stat({ label, value, tone, hint }: { label: string; value: number | string; tone?: 'danger' | 'success' | 'brand'; hint?: string }) {
  const color = tone === 'danger' ? colors.danger : tone === 'success' ? colors.success : tone === 'brand' ? colors.link : colors.text;
  return (
    <Card style={{ minWidth: 150, flex: '1 1 150px' }}>
      <div style={{ color: colors.subtle, font: token('font.body.small', '12px/16px sans-serif') }}>{label}</div>
      <div style={{ color, font: token('font.heading.xlarge', '600 29px/32px sans-serif'), marginTop: space.xs }}>{value}</div>
      {hint && <div style={{ color: colors.subtlest, font: token('font.body.small', '12px/16px sans-serif'), marginTop: space.xs }}>{hint}</div>}
    </Card>
  );
}

export function Muted({ children, small }: { children: React.ReactNode; small?: boolean }) {
  return <span style={{ color: colors.subtle, font: small ? token('font.body.small', '12px/16px sans-serif') : undefined }}>{children}</span>;
}

export function Loading({ label = 'Loading…' }: { label?: string }) {
  return (
    <Row gap="s" style={{ padding: space.l }}>
      <Spinner size="medium" label={label} />
      <Muted>{label}</Muted>
    </Row>
  );
}

export function ErrorMessage({ error, title = 'Something went wrong', onRetry }: { error: unknown; title?: string; onRetry?: () => void }) {
  const message = error instanceof Error ? error.message : String(error);
  return (
    <SectionMessage
      appearance="error"
      title={title}
      actions={onRetry ? [<SectionMessageAction key="retry" onClick={onRetry}>Try again</SectionMessageAction>] : []}
    >
      <p>{message}</p>
    </SectionMessage>
  );
}

export function SectionTitle({ children, actions }: { children: React.ReactNode; actions?: React.ReactNode }) {
  return (
    <Row justify="space-between" style={{ marginBottom: space.s }}>
      <Heading size="small">{children}</Heading>
      {actions}
    </Row>
  );
}

export function statusLozenge(category: string | undefined, label: string): React.ReactElement {
  const appearance = category === 'done' ? 'success' : category === 'indeterminate' ? 'inprogress' : 'default';
  return <Lozenge appearance={appearance}>{label}</Lozenge>;
}

/** BCF status words → lozenge colour. */
export function bcfStatusLozenge(status: string | undefined): React.ReactElement | null {
  if (!status) return null;
  const s = status.toLowerCase();
  const appearance = /resolved|closed|done|approved/.test(s) ? 'success' : /active|progress|assigned/.test(s) ? 'inprogress' : /reopen/.test(s) ? 'moved' : 'new';
  return <Lozenge appearance={appearance}>{status}</Lozenge>;
}

export function disciplineLozenge(d: string | undefined): React.ReactElement | null {
  if (!d) return null;
  return <Lozenge appearance={d.includes('×') ? 'removed' : 'default'}>{d}</Lozenge>;
}

/** The Jira user's locale (from the Forge context), so dates match Jira rather than the browser language. */
let dateLocale = 'en-US';

export function setDateLocale(locale: string | undefined): void {
  const tag = locale?.replace('_', '-');
  if (!tag) return;
  try {
    new Intl.DateTimeFormat(tag);
    dateLocale = tag;
  } catch {
    /* unknown tag: keep the default */
  }
}

export function formatDate(iso: string | undefined, withTime = false): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleString(dateLocale, withTime ? { dateStyle: 'medium', timeStyle: 'short' } : { dateStyle: 'medium' });
}

export function plural(n: number, one: string, many = `${one}s`): string {
  return `${n} ${n === 1 ? one : many}`;
}

/** Image from bytes (object URL) with cleanup. */
export function BytesImage({ bytes, alt, style }: { bytes?: Uint8Array; alt: string; style?: React.CSSProperties }) {
  const [url, setUrl] = React.useState<string>();
  React.useEffect(() => {
    if (!bytes) return undefined;
    const u = URL.createObjectURL(new Blob([bytes as BlobPart], { type: bytes[0] === 0xff ? 'image/jpeg' : 'image/png' }));
    setUrl(u);
    return () => URL.revokeObjectURL(u);
  }, [bytes]);
  if (!bytes) return <ImagePlaceholder style={style} />;
  return url ? <img src={url} alt={alt} style={{ objectFit: 'cover', borderRadius: 4, display: 'block', ...style }} /> : null;
}

export function ImagePlaceholder({ style, label = 'No snapshot' }: { style?: React.CSSProperties; label?: string }) {
  return (
    <div
      style={{
        background: colors.sunken,
        color: colors.subtlest,
        borderRadius: 4,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        font: token('font.body.small', '12px/16px sans-serif'),
        ...style,
      }}
    >
      {label}
    </div>
  );
}

/** Hook for async data with reload. */
export function useAsync<T>(fn: () => Promise<T>, deps: React.DependencyList): { data?: T; error?: unknown; loading: boolean; reload: () => void } {
  const [state, setState] = React.useState<{ data?: T; error?: unknown; loading: boolean }>({ loading: true });
  const [tick, setTick] = React.useState(0);
  React.useEffect(() => {
    let alive = true;
    setState((s) => ({ ...s, loading: true, error: undefined }));
    fn().then(
      (data) => alive && setState({ data, loading: false }),
      (error: unknown) => alive && setState({ error, loading: false }),
    );
    return () => {
      alive = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [...deps, tick]);
  return { ...state, reload: () => setTick((t) => t + 1) };
}
