package com.pijamaparty.store.catalog.application;

import com.pijamaparty.store.catalog.domain.PhotoImportPlan;
import com.pijamaparty.store.platform.domain.Actor;
import java.util.List;
import java.util.Objects;

/** UC-48: what importing a zip with one folder per product would do. It stores nothing. */
public interface PreviewPhotoImport {

    Result execute(Query query);

    record Query(Actor actor, List<PhotoImportPlan.Folder> folders) {

        public Query {
            Objects.requireNonNull(actor, "actor");
            folders = List.copyOf(folders);
        }
    }

    sealed interface Result {

        record Previewed(PhotoImportPlan plan) implements Result {}

        record Forbidden() implements Result {}
    }
}
