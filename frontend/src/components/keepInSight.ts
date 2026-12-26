/**
 * Scrolls a strip just enough to show one of its items, never the page: the product gallery's thumbnails and the
 * account area's row of pills (T-E7-60). `clear` leaves that many px between the item and the strip's sides.
 */
export function keepInSight(list: HTMLElement, item: HTMLElement, clear = 0) {
  if (item.offsetLeft - clear < list.scrollLeft) {
    list.scrollLeft = item.offsetLeft - clear;
  } else if (item.offsetLeft + item.offsetWidth + clear > list.scrollLeft + list.clientWidth) {
    list.scrollLeft = item.offsetLeft + item.offsetWidth + clear - list.clientWidth;
  }
  if (item.offsetTop < list.scrollTop) {
    list.scrollTop = item.offsetTop;
  } else if (item.offsetTop + item.offsetHeight > list.scrollTop + list.clientHeight) {
    list.scrollTop = item.offsetTop + item.offsetHeight - list.clientHeight;
  }
}
