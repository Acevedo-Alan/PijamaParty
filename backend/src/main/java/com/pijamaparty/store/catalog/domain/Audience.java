package com.pijamaparty.store.catalog.domain;

import java.util.Collection;
import java.util.EnumSet;
import java.util.List;
import java.util.Set;

/** Who a product is made for (UC-02 filter). Stored by name (V49 check). */
public enum Audience {
    WOMEN,
    MEN,
    /** For women and men alike (T-E1-32): it shows under both. */
    UNISEX,
    KIDS;

    /** UC-02: the audiences of the products a filter by these ones shows. */
    public static Set<Audience> shownBy(Collection<Audience> chosen) {
        Set<Audience> shown = EnumSet.noneOf(Audience.class);
        shown.addAll(chosen);
        if (shown.contains(WOMEN) || shown.contains(MEN)) {
            shown.add(UNISEX);
        }
        return shown;
    }

    /** UC-02: the audiences that have something to show, given the ones of the listed products, in enum order. */
    public static List<Audience> offeredFor(Collection<Audience> ofProducts) {
        Set<Audience> offered = EnumSet.noneOf(Audience.class);
        offered.addAll(ofProducts);
        if (offered.contains(UNISEX)) {
            offered.add(WOMEN);
            offered.add(MEN);
        }
        return List.copyOf(offered);
    }
}
