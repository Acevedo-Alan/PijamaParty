import { esAdmin } from '../../i18n/esAdmin.ts';
import type { UploadAnswer } from './productsApi.ts';

/** The reason of an answer that will not change by sending the same photo again (UC-06). */
export function uploadRejection(answer: Exclude<UploadAnswer, { status: 'uploaded' } | { status: 'busy' }>): string {
  switch (answer.status) {
    case 'tooManyImages':
      return esAdmin.photos.tooMany;
    case 'fileTooLarge':
      return esAdmin.photos.fileTooLarge;
    case 'invalid':
      return esAdmin.photos.problems[answer.problem];
    case 'notFound':
      return esAdmin.productEdit.notFound;
  }
}
