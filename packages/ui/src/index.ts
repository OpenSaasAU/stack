export { AdminUI } from './components/AdminUI.js'
export { Dashboard } from './components/Dashboard.js'
export { Navigation, NavLink } from './components/Navigation.js'
export { UserMenu } from './components/UserMenu.js'
export { ThemeToggle } from './components/ThemeToggle.js'
export { ThemeScript } from './components/ThemeScript.js'
export { ListView } from './components/ListView.js'
export { ListViewClient } from './components/ListViewClient.js'
export { FilterBuilder } from './components/FilterBuilder.js'
export { RowSelectionBar } from './components/RowSelectionBar.js'
export { BulkActions } from './components/BulkActions.js'
export { RowActions } from './components/RowActions.js'
export { ItemForm } from './components/ItemForm.js'
export { ItemFormClient } from './components/ItemFormClient.js'
export { RelationshipTable } from './components/RelationshipTable.js'
export { RelationshipTableClient } from './components/RelationshipTableClient.js'
export { RelationshipCreateDrawer } from './components/RelationshipCreateDrawer.js'
export { RelationshipLinkControl } from './components/RelationshipLinkControl.js'
export { SingletonView } from './components/SingletonView.js'
export { ConfirmDialog } from './components/ConfirmDialog.js'
export { LoadingSpinner } from './components/LoadingSpinner.js'
export {
  AdminLoading,
  SkeletonLoader,
  TableSkeleton,
  FormSkeleton,
  PageHeaderSkeleton,
  ListViewSkeleton,
  ItemFormSkeleton,
  DashboardSkeleton,
} from './components/SkeletonLoader.js'
export { PageHeader } from './components/PageHeader.js'
export { EmptyState } from './components/EmptyState.js'

export { Badge, badgeVariants } from './primitives/badge.js'
export type { BadgeProps } from './primitives/badge.js'

export { Avatar } from './primitives/avatar.js'
export type { AvatarProps } from './primitives/avatar.js'
export { getInitials, getAvatarTone, AVATAR_TONES } from './lib/avatar.js'

export {
  TextField,
  IntegerField,
  DecimalField,
  CheckboxField,
  SelectField,
  TimestampField,
  CalendarDayField,
  PasswordField,
  RelationshipField,
  FieldRenderer,
  useFieldValidity,
  fieldComponentRegistry,
  registerFieldComponent,
  getFieldComponent,
  FieldRoot,
  FieldLabel,
  FieldHelp,
  FieldError,
  FieldWarning,
  FieldReadValue,
} from './components/fields/index.js'

export {
  TextCell,
  IntegerCell,
  CheckboxCell,
  SelectCell,
  TimestampCell,
  CalendarDayCell,
  RelationshipCell,
  PasswordCell,
  JsonCell,
  AvatarLabelCell,
  CellRenderer,
  cellComponentRegistry,
  registerCellComponent,
  getCellComponent,
} from './components/cells/index.js'
export type { CellComponent, CellComponentProps, CellValue } from './components/cells/index.js'

export type { AdminUIProps } from './components/AdminUI.js'
export type { DashboardProps } from './components/Dashboard.js'
export type { NavigationProps, NavLinkProps } from './components/Navigation.js'
export type { UserMenuProps } from './components/UserMenu.js'
export type { ThemeToggleProps } from './components/ThemeToggle.js'
export type { ListViewProps } from './components/ListView.js'
export type { ListViewClientProps, FilterRemoval } from './components/ListViewClient.js'
export type {
  FilterBuilderProps,
  FilterBuilderClassNames,
  FilterBuilderHandle,
} from './components/FilterBuilder.js'
export type {
  RowSelectionBarProps,
  RowSelectionBarClassNames,
} from './components/RowSelectionBar.js'
export type { BulkActionsProps, SerializedBulkAction } from './components/BulkActions.js'
export type { RowActionsProps, SerializedRowAction } from './components/RowActions.js'
export type { ItemFormProps } from './components/ItemForm.js'
export type { ItemFormClientProps } from './components/ItemFormClient.js'
export type { RelationshipTableProps } from './components/RelationshipTable.js'
export type { RelationshipTableClientProps } from './components/RelationshipTableClient.js'
export type { RelationshipCreateDrawerProps } from './components/RelationshipCreateDrawer.js'
export type { RelationshipLinkControlProps } from './components/RelationshipLinkControl.js'

export { adminMetadata } from './lib/adminMetadata.js'
export type { AdminMetadataInput } from './lib/adminMetadata.js'
export { deriveCurrentPath } from './lib/currentPath.js'

export { deriveItemViewLayout } from './lib/deriveItemView.js'
export type {
  ItemViewLayout,
  ItemViewArrangement,
  RelationshipTableSection,
} from './lib/deriveItemView.js'
export type { SingletonViewProps } from './components/SingletonView.js'
export type { ConfirmDialogProps } from './components/ConfirmDialog.js'
export type { LoadingSpinnerProps } from './components/LoadingSpinner.js'
export type { SkeletonLoaderProps } from './components/SkeletonLoader.js'
export type { PageHeaderProps, PageHeaderClassNames } from './components/PageHeader.js'
export type { EmptyStateProps, EmptyStateClassNames } from './components/EmptyState.js'

export type {
  TextFieldProps,
  IntegerFieldProps,
  DecimalFieldProps,
  CheckboxFieldProps,
  SelectFieldProps,
  TimestampFieldProps,
  CalendarDayFieldProps,
  PasswordFieldProps,
  RelationshipFieldProps,
  FieldRendererProps,
  FieldComponent,
  FieldComponentProps,
} from './components/fields/index.js'

export {
  ItemCreateForm,
  ItemEditForm,
  ListTable,
  SearchBar,
  DeleteButton,
} from './components/standalone/index.js'

export type {
  ItemCreateFormProps,
  ItemEditFormProps,
  ListTableProps,
  ListTableClassNames,
  SearchBarProps,
  SearchBarClassNames,
  DeleteButtonProps,
  DeleteButtonClassNames,
  ItemFormClassNames,
} from './components/standalone/index.js'

export { cn, formatListName, formatFieldName, isNumericField } from './lib/utils.js'

export { getRelationshipOptions } from './lib/getRelationshipOptions.js'
export type { RelationshipOption, RelationshipOptionsArgs } from './lib/getRelationshipOptions.js'

export {
  useRowSelection,
  isPageFullySelected,
  getPageCheckboxState,
} from './lib/useRowSelection.js'
export type { RowSelection } from './lib/useRowSelection.js'

export { compileTheme, presetThemes } from './lib/theme.js'

export { type ListDensity, DENSITY_STORAGE_KEY } from './lib/density.js'

export {
  type ThemeChoice,
  THEME_STORAGE_KEY,
  themeInitScript,
  applyThemeChoice,
  readStoredChoice,
} from './lib/theme-mode.js'
