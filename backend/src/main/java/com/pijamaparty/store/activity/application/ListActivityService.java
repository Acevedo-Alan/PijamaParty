package com.pijamaparty.store.activity.application;

import com.pijamaparty.store.activity.api.AdministratorNames;
import com.pijamaparty.store.activity.api.SubjectType;
import com.pijamaparty.store.activity.domain.ActivityPeriod;
import com.pijamaparty.store.platform.domain.Role;
import com.pijamaparty.store.platform.domain.UserId;
import java.time.Clock;
import java.util.List;
import java.util.Optional;
import java.util.Set;
import java.util.stream.Collectors;
import java.util.stream.Stream;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
class ListActivityService implements ListActivity {

    private final ActivityPages pages;
    private final AdministratorNames names;
    private final Clock clock;

    ListActivityService(ActivityPages pages, AdministratorNames names, Clock clock) {
        this.pages = pages;
        this.names = names;
        this.clock = clock;
    }

    @Override
    @Transactional(readOnly = true)
    public Result execute(Query query) {
        if (!query.actor().is(Role.ADMIN)) {
            return new Result.Forbidden();
        }
        Optional<ActivityPeriod> period = ActivityPeriod.of(query.from(), query.to());
        if (period.isEmpty()) {
            return new Result.InvalidPeriod();
        }
        List<RecordedActivity> rows = pages.page(query.area(), period.get().start(clock.getZone()),
            period.get().end(clock.getZone()), Math.multiplyExact(query.page(), PAGE_SIZE), PAGE_SIZE + 1);
        boolean hasMore = rows.size() > PAGE_SIZE;
        List<RecordedActivity> page = hasMore ? rows.subList(0, PAGE_SIZE) : rows;
        return new Result.Listed(page, hasMore, names.namesOf(administratorsIn(page)));
    }

    private static Set<UserId> administratorsIn(List<RecordedActivity> page) {
        return page.stream().map(RecordedActivity::entry)
            .flatMap(entry -> Stream.concat(Stream.of(entry.administrator()), Stream.of(entry.subject())
                .filter(subject -> subject.type() == SubjectType.ADMINISTRATOR)
                .flatMap(subject -> subject.id().stream()).map(UserId::of)))
            .collect(Collectors.toSet());
    }
}
