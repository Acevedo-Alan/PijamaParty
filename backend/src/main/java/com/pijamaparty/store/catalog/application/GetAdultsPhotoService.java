package com.pijamaparty.store.catalog.application;

import com.pijamaparty.store.catalog.domain.ProductImage;
import org.springframework.stereotype.Service;

@Service
class GetAdultsPhotoService implements GetAdultsPhoto {

    private final AdultsPhotos photos;

    GetAdultsPhotoService(AdultsPhotos photos) {
        this.photos = photos;
    }

    @Override
    public Result execute() {
        return photos.newestFirst().stream().findFirst()
            .<Result>map(key -> new Result.Chosen(ProductImage.WIDTHS.stream()
                .map(width -> new ProductView.ImageFile(width, key.fileName(width)))
                .toList()))
            .orElseGet(Result.StorePhoto::new);
    }
}
