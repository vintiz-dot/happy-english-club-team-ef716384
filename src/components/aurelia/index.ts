/**
 * Project Aurelia primitives: one import path for every portal.
 *   import { Page, PageHeader, Section, Money } from "@/components/aurelia";
 * Presentational only: they take data and callbacks and never fetch.
 * Reference: docs/project-aurelia/DESIGN_SYSTEM.md. Contract: docs/project-aurelia/DESIGN_CONTRACT.md s.4.
 * Everything resolves only inside an element carrying data-hec-theme="ivory".
 */
export { Page, type PageProps, type PageVariant } from "./Page";
export { PageHeader, type PageHeaderProps, type BreadcrumbStep } from "./PageHeader";
export { Section, type SectionProps } from "./Section";
export {
  Surface,
  SurfaceLink,
  surfaceClass,
  type SurfaceProps,
  type SurfaceLinkProps,
  type SurfaceTone,
  type SurfacePadding,
} from "./Surface";
export { Split, type SplitProps, type SplitRatio, type SplitPhoneOrder } from "./Split";
export { Stat, StatRow, type StatProps, type StatRowProps, type StatDirection } from "./Stat";
export { StatusBadge, type StatusBadgeProps } from "./StatusBadge";
export { EmptyState, type EmptyStateProps, type EmptyKind } from "./EmptyState";
export { ErrorState, type ErrorStateProps } from "./ErrorState";
export {
  SkeletonText,
  SkeletonRows,
  SkeletonCard,
  type SkeletonTextProps,
  type SkeletonRowsProps,
  type SkeletonCardProps,
} from "./Skeleton";
export {
  Table,
  Thead,
  Tbody,
  Th,
  Tr,
  Td,
  TdNum,
  RowActions,
  RowList,
  RowItem,
  type TableProps,
  type TheadProps,
  type ThProps,
  type TrProps,
  type SortDirection,
  type RowItemProps,
  type RowField,
} from "./DataTable";
export { FilterBar, type FilterBarProps } from "./FilterBar";
export {
  UnderlineTabs,
  UnderlineTabsContent,
  type UnderlineTabsProps,
  type UnderlineTabItem,
} from "./UnderlineTabs";
export { Money, type MoneyProps, type MoneyTone } from "./Money";
export {
  ChartFrame,
  chartTheme,
  type ChartFrameProps,
  type ChartLegendItem,
  type ChartSeries,
  type AureliaChartTheme,
} from "./ChartFrame";
export { Timeline, TimelineItem, type TimelineItemProps } from "./Timeline";
export { TextLink, type TextLinkProps } from "./TextLink";
export { FOCUS, NAME, EYEBROW, type Tone, type HeadingLevel, type ActionSpec, type ActionTarget } from "./shared";
