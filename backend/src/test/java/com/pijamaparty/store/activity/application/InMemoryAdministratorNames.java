package com.pijamaparty.store.activity.application;

import com.pijamaparty.store.activity.api.AdministratorNames;
import com.pijamaparty.store.platform.domain.UserId;
import java.util.Collection;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;
import java.util.stream.Collectors;

/** Fake of {@link AdministratorNames}. */
public class InMemoryAdministratorNames implements AdministratorNames {

    private final Map<UserId, String> names = new ConcurrentHashMap<>();

    public void add(UserId administrator, String name) {
        names.put(administrator, name);
    }

    @Override
    public Map<UserId, String> namesOf(Collection<UserId> ids) {
        return names.entrySet().stream().filter(entry -> ids.contains(entry.getKey()))
            .collect(Collectors.toMap(Map.Entry::getKey, Map.Entry::getValue));
    }
}
