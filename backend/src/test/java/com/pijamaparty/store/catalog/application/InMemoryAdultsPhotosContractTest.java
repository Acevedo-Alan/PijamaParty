package com.pijamaparty.store.catalog.application;

class InMemoryAdultsPhotosContractTest extends AdultsPhotosContractTest {

    private final InMemoryImageStore files = new InMemoryImageStore();

    @Override
    protected ImageStore store() {
        return files;
    }

    @Override
    protected AdultsPhotos photos() {
        return files;
    }
}
