package com.pijamaparty.store.catalog.application;

import java.util.List;

/** UC-30 and UC-32: the photo the administrator chose for the "Adultos" card of the home page, if any. */
public interface GetAdultsPhoto {

    Result execute();

    sealed interface Result {

        /** The WebP renditions of UC-06. */
        record Chosen(List<ProductView.ImageFile> files) implements Result {

            public Chosen {
                files = List.copyOf(files);
            }
        }

        /** The card shows the store's own photo. */
        record StorePhoto() implements Result {}
    }
}
