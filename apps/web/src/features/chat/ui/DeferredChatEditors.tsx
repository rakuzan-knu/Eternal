import { lazy, type ComponentProps } from 'react';
import { DeferredFeatureBoundary } from './DeferredFeatureBoundary';
import { l10n } from '@/shared/lib/i18n';

const DocumentEditor = lazy(() => import('./DocumentPreviewModal'));
const ImageEditor = lazy(() => import('@/shared/ui/ImageEditorModal'));
const VideoEditor = lazy(() => import('@/shared/ui/VideoEditorModal'));

export function DeferredDocumentPreviewModal(props: ComponentProps<typeof DocumentEditor>) {
  return (
    <DeferredFeatureBoundary label={l10n('document preview')} onClose={props.onClose}>
      <DocumentEditor {...props} />
    </DeferredFeatureBoundary>
  );
}

export function DeferredImageEditorModal(props: ComponentProps<typeof ImageEditor>) {
  return (
    <DeferredFeatureBoundary label={l10n('image editor')} onClose={props.onCancel}>
      <ImageEditor {...props} />
    </DeferredFeatureBoundary>
  );
}

export function DeferredVideoEditorModal(props: ComponentProps<typeof VideoEditor>) {
  return (
    <DeferredFeatureBoundary label={l10n('video editor')} onClose={props.onCancel}>
      <VideoEditor {...props} />
    </DeferredFeatureBoundary>
  );
}
